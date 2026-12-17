use crate::config::AppConfig;
use base64::Engine as _;
use image::imageops::FilterType;
use image::{DynamicImage, GenericImageView, GrayImage, ImageFormat, Luma};
use serde::Serialize;
use std::collections::HashMap;
use std::io::Cursor;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::UNIX_EPOCH;
use tract_onnx::prelude::*;

type RunnableModel = TypedRunnableModel;
type ModelKey = (PathBuf, u64, u64);

static MODEL_CACHE: OnceLock<Mutex<HashMap<ModelKey, Arc<RunnableModel>>>> = OnceLock::new();
static DEPTH_LOCK: OnceLock<Mutex<()>> = OnceLock::new();
static DEPTH_LATEST: AtomicU64 = AtomicU64::new(0);

pub const RMBG_FILE: &str = "rmbg.onnx";
pub const DEPTH_FILE: &str = "depth_anything_small.onnx";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PreprocessorsStatus {
    pub rmbg: bool,
    pub depth: bool,
    pub dir: String,
}

fn is_model_file(path: &Path) -> bool {
    std::fs::metadata(path)
        .map(|m| m.is_file() && m.len() > 1_000_000)
        .unwrap_or(false)
}

pub fn status(cfg: &AppConfig) -> PreprocessorsStatus {
    let dir = cfg.preprocessors_dir();
    PreprocessorsStatus {
        rmbg: is_model_file(&dir.join(RMBG_FILE)),
        depth: is_model_file(&dir.join(DEPTH_FILE)),
        dir: dir.to_string_lossy().to_string(),
    }
}

fn file_signature(path: &Path) -> Result<(u64, u64), String> {
    let md = std::fs::metadata(path)
        .map_err(|_| format!("ONNX preprocessor not found at {}", path.display()))?;
    if !md.is_file() || md.len() <= 1_000_000 {
        return Err(format!(
            "ONNX preprocessor looks incomplete: {}",
            path.display()
        ));
    }
    let mtime = md
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(0);
    Ok((md.len(), mtime))
}

fn load_model(onnx_path: &Path, input_shape: [usize; 4]) -> Result<Arc<RunnableModel>, String> {
    let cache = MODEL_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
    let mut guard = cache.lock().map_err(|e| e.to_string())?;
    let (len, mtime) = file_signature(onnx_path)?;
    let key = (onnx_path.to_path_buf(), len, mtime);
    if let Some(m) = guard.get(&key) {
        return Ok(Arc::clone(m));
    }

    let model = tract_onnx::onnx()
        .model_for_path(onnx_path)
        .map_err(|e| format!("Failed to load ONNX {}: {e}", onnx_path.display()))?
        .with_input_fact(0, f32::fact(input_shape).into())
        .map_err(|e| format!("ONNX input fact error: {e}"))?
        .into_optimized()
        .map_err(|e| format!("ONNX optimize error: {e}"))?
        .into_runnable()
        .map_err(|e| format!("ONNX runnable error: {e}"))?;

    guard.insert(key, Arc::clone(&model));
    Ok(model)
}

fn decode_image_data_url(input: &str) -> Result<DynamicImage, String> {
    let b64 = input
        .split_once(',')
        .map(|(_, rest)| rest)
        .unwrap_or(input)
        .trim();
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(b64)
        .map_err(|e| format!("Image base64 decode error: {e}"))?;
    image::load_from_memory(&bytes).map_err(|e| format!("Image decode error: {e}"))
}

fn encode_png_data_url(img: &DynamicImage) -> Result<String, String> {
    let mut buf = Cursor::new(Vec::new());
    img.write_to(&mut buf, ImageFormat::Png)
        .map_err(|e| format!("PNG encode error: {e}"))?;
    let b64 = base64::engine::general_purpose::STANDARD.encode(buf.into_inner());
    Ok(format!("data:image/png;base64,{b64}"))
}

/// Run RMBG-1.4 and return a grayscale mask PNG data URL (white = subject, black = background).
pub fn run_bg_removal(cfg: &AppConfig, image_data_url: &str) -> Result<String, String> {
    let onnx_path = cfg.preprocessors_dir().join(RMBG_FILE);
    let img = decode_image_data_url(image_data_url)?;
    let model = load_model(&onnx_path, [1, 3, 1024, 1024])?;
    let (orig_w, orig_h) = img.dimensions();
    if orig_w == 0 || orig_h == 0 {
        return Err("Empty image".to_string());
    }

    let target = 1024u32;
    let resized = img
        .resize_exact(target, target, FilterType::Triangle)
        .to_rgb8();
    let hw = (target * target) as usize;
    let mut data = vec![0f32; 3 * hw];
    for (x, y, px) in resized.enumerate_pixels() {
        let idx = y as usize * target as usize + x as usize;
        for c in 0..3 {
            // RMBG-1.4: x / 255, mean 0.5, std 1.0
            data[c * hw + idx] = px[c] as f32 / 255.0 - 0.5;
        }
    }

    let tensor: Tensor =
        tract_onnx::prelude::tract_ndarray::Array4::from_shape_vec((1, 3, 1024, 1024), data)
            .map_err(|e| e.to_string())?
            .into();
    let outputs = model
        .run(tvec!(tensor.into()))
        .map_err(|e| format!("RMBG inference failed: {e}"))?;
    let out = outputs[0]
        .to_plain_array_view::<f32>()
        .map_err(|e| format!("RMBG output decode error: {e}"))?;

    let mut mn = f32::MAX;
    let mut mx = f32::MIN;
    for v in out.iter() {
        mn = mn.min(*v);
        mx = mx.max(*v);
    }
    let apply_sigmoid = mx > 1.001 || mn < -0.001;

    let shape = out.shape().to_vec();
    let flat: Vec<f32> = out.iter().copied().collect();
    if flat.len() != hw
        || shape.len() < 2
        || shape[shape.len() - 1] != target as usize
        || shape[shape.len() - 2] != target as usize
    {
        return Err(format!("Unexpected RMBG output shape: {shape:?}"));
    }
    let mut mask = GrayImage::new(target, target);
    for y in 0..target {
        for x in 0..target {
            let raw = flat[y as usize * target as usize + x as usize];
            let p = if apply_sigmoid {
                1.0 / (1.0 + (-raw).exp())
            } else {
                raw
            };
            let g = (p.clamp(0.0, 1.0) * 255.0).round() as u8;
            mask.put_pixel(x, y, Luma([g]));
        }
    }

    let full = DynamicImage::ImageLuma8(mask).resize_exact(orig_w, orig_h, FilterType::Lanczos3);
    encode_png_data_url(&full)
}

/// Run Depth Anything (Small) and return a grayscale depth map PNG data URL (brighter = nearer).
pub fn run_depth_map(cfg: &AppConfig, image_data_url: &str) -> Result<String, String> {
    let job_id = DEPTH_LATEST.fetch_add(1, Ordering::SeqCst) + 1;
    let depth_lock = DEPTH_LOCK.get_or_init(|| Mutex::new(()));
    let _depth_guard = depth_lock.lock().map_err(|e| e.to_string())?;
    if DEPTH_LATEST.load(Ordering::SeqCst) != job_id {
        return Err("Depth map request superseded".to_string());
    }
    let onnx_path = cfg.preprocessors_dir().join(DEPTH_FILE);
    let img = decode_image_data_url(image_data_url)?;
    let model = load_model(&onnx_path, [1, 3, 518, 518])?;
    let (orig_w, orig_h) = img.dimensions();
    if orig_w == 0 || orig_h == 0 {
        return Err("Empty image".to_string());
    }

    let target = 518u32;
    let resized = img
        .resize_exact(target, target, FilterType::CatmullRom)
        .to_rgb8();
    let mean = [0.485f32, 0.456, 0.406];
    let std = [0.229f32, 0.224, 0.225];
    let hw = (target * target) as usize;
    let mut data = vec![0f32; 3 * hw];
    for (x, y, px) in resized.enumerate_pixels() {
        let idx = y as usize * target as usize + x as usize;
        for c in 0..3 {
            data[c * hw + idx] = (px[c] as f32 / 255.0 - mean[c]) / std[c];
        }
    }

    let tensor: Tensor =
        tract_onnx::prelude::tract_ndarray::Array4::from_shape_vec((1, 3, 518, 518), data)
            .map_err(|e| e.to_string())?
            .into();
    let outputs = model
        .run(tvec!(tensor.into()))
        .map_err(|e| format!("Depth inference failed: {e}"))?;
    let out = outputs[0]
        .to_plain_array_view::<f32>()
        .map_err(|e| format!("Depth output decode error: {e}"))?;

    let mut mn = f32::MAX;
    let mut mx = f32::MIN;
    for v in out.iter() {
        mn = mn.min(*v);
        mx = mx.max(*v);
    }
    let range = (mx - mn).max(1e-6);

    let shape = out.shape().to_vec();
    let flat: Vec<f32> = out.iter().copied().collect();
    if flat.len() != hw
        || shape.len() < 2
        || shape[shape.len() - 1] != target as usize
        || shape[shape.len() - 2] != target as usize
    {
        return Err(format!("Unexpected depth output shape: {shape:?}"));
    }
    let mut depth = GrayImage::new(target, target);
    for y in 0..target {
        for x in 0..target {
            let v = flat[y as usize * target as usize + x as usize];
            let norm = ((v - mn) / range).clamp(0.0, 1.0);
            depth.put_pixel(x, y, Luma([(norm * 255.0).round() as u8]));
        }
    }

    let full = DynamicImage::ImageLuma8(depth).resize_exact(orig_w, orig_h, FilterType::Lanczos3);
    encode_png_data_url(&full)
}
