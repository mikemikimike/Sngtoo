use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoraRecent {
    pub path: String,
    #[serde(default)]
    pub used_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PresetLora {
    pub path: String,
    pub multiplier: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PromptPreset {
    pub id: String,
    pub name: String,
    pub family: String, // "anima" | "sdxl" | "any"
    pub prompt: String,
    pub negative_prompt: String,
    pub width: u32,
    pub height: u32,
    pub steps: u32,
    pub cfg_scale: f32,
    pub sampling_method: String,
    pub scheduler: String,
    pub clip_skip: i32,
    #[serde(default)]
    pub hires_enabled: bool,
    #[serde(default = "default_hires_upscaler_name")]
    pub hires_upscaler: String,
    #[serde(default = "default_hires_scale_preset")]
    pub hires_scale: f32,
    #[serde(default = "default_hires_steps_preset")]
    pub hires_steps: u32,
    #[serde(default = "default_hires_denoise_preset")]
    pub hires_denoise: f32,
    #[serde(default)]
    pub face_fix_enabled: bool,
    #[serde(default)]
    pub hand_fix_enabled: bool,
    /// Checkpoint or diffusion model name substring. Empty keeps the current model.
    #[serde(default)]
    pub model_name: String,
    #[serde(default)]
    pub loras: Vec<PresetLora>,
    /// -1 keeps a random seed.
    #[serde(default = "default_seed_preset")]
    pub seed: i64,
}

fn default_hires_upscaler_name() -> String {
    "Latent".to_string()
}
fn default_hires_scale_preset() -> f32 {
    1.5
}
fn default_hires_steps_preset() -> u32 {
    14
}
fn default_hires_denoise_preset() -> f32 {
    0.45
}
fn default_seed_preset() -> i64 {
    -1
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub engine_dir: String,
    pub model_dirs: Vec<String>,
    #[serde(default)]
    pub upscaler_dir: String,
    #[serde(default)]
    pub embd_dir: String,
    pub output_dir: String,
    #[serde(default = "default_filename_template")]
    pub filename_template: String,
    /// Keep pre-detailer intermediate images when Face/Hand Fix runs automatically.
    #[serde(default)]
    pub save_intermediate_images: bool,
    #[serde(default = "default_language")]
    pub language: String,
    /// UI font-size multiplier (1.0 = default).
    #[serde(default = "default_ui_scale")]
    pub ui_scale: f32,
    pub port: u16,
    #[serde(default = "default_true")]
    pub mcp_enabled: bool,
    #[serde(default = "default_mcp_port")]
    pub mcp_port: u16,
    #[serde(default)]
    pub extra_args: Vec<String>,
    #[serde(default)]
    pub offload_to_cpu: bool,
    #[serde(default)]
    pub vae_on_cpu: bool,
    #[serde(default)]
    pub clip_on_cpu: bool,
    #[serde(default = "default_true")]
    pub flash_attn: bool,
    #[serde(default)]
    pub vae_tiling: bool,
    #[serde(default = "default_presets")]
    pub presets: Vec<PromptPreset>,
    /// Favorite LoRA paths/keys shown with a star in the LoRA browser.
    #[serde(default)]
    pub lora_favorites: Vec<String>,
    /// Recently used LoRAs, most recent first.
    #[serde(default)]
    pub lora_recent: Vec<LoraRecent>,
    /// Optional user-specified cover image path keyed by normalized LoRA path.
    #[serde(default)]
    pub lora_covers: HashMap<String, String>,
    /// Allow fetching LoRA metadata, preview images, and links from Civitai.
    #[serde(default = "default_true")]
    pub civitai_enabled: bool,
}

fn default_true() -> bool {
    true
}

fn default_ui_scale() -> f32 {
    1.0
}

fn default_mcp_port() -> u16 {
    17861
}

fn default_filename_template() -> String {
    "{date}/{seq:5d}_{seed}".to_string()
}

fn default_language() -> String {
    "en".to_string()
}

pub fn default_presets() -> Vec<PromptPreset> {
    vec![
        PromptPreset {
            id: "anima-portrait".into(),
            name: "Anima Portrait".into(),
            family: "anima".into(),
            prompt: "masterpiece, best quality, anime illustration, 1girl, solo, expressive eyes, detailed lighting".into(),
            negative_prompt: "lowres, bad anatomy, bad hands, extra digits, worst quality, low quality, blurry, watermark".into(),
            width: 832,
            height: 1216,
            steps: 24,
            cfg_scale: 4.5,
            sampling_method: "euler".into(),
            scheduler: "discrete".into(),
            clip_skip: -1,
            hires_enabled: false,
            hires_upscaler: default_hires_upscaler_name(),
            hires_scale: default_hires_scale_preset(),
            hires_steps: default_hires_steps_preset(),
            hires_denoise: default_hires_denoise_preset(),
            face_fix_enabled: false,
            hand_fix_enabled: false,
            model_name: String::new(),
            loras: Vec::new(),
            seed: -1,
        },
        PromptPreset {
            id: "ilxl-crisp".into(),
            name: "IllustriousXL Crisp".into(),
            family: "sdxl".into(),
            prompt: "masterpiece, best quality, newest, absurdres, highres, 1girl, solo".into(),
            negative_prompt: "lowres, worst quality, low quality, bad anatomy, bad hands, missing fingers, extra digits, blurry, jpeg artifacts, signature, watermark".into(),
            width: 832,
            height: 1216,
            steps: 24,
            cfg_scale: 5.5,
            sampling_method: "euler_a".into(),
            scheduler: "karras".into(),
            clip_skip: 2,
            hires_enabled: false,
            hires_upscaler: default_hires_upscaler_name(),
            hires_scale: default_hires_scale_preset(),
            hires_steps: default_hires_steps_preset(),
            hires_denoise: default_hires_denoise_preset(),
            face_fix_enabled: true,
            hand_fix_enabled: false,
            model_name: String::new(),
            loras: Vec::new(),
            seed: -1,
        },
        PromptPreset {
            id: "ilxl-hires-full".into(),
            name: "IllustriousXL + Hires & Face".into(),
            family: "sdxl".into(),
            prompt: "masterpiece, best quality, newest, absurdres, full body, detailed background".into(),
            negative_prompt: "lowres, worst quality, low quality, bad anatomy, bad hands, extra digits, deformed face, blurry, watermark".into(),
            width: 832,
            height: 1216,
            steps: 24,
            cfg_scale: 5.5,
            sampling_method: "euler_a".into(),
            scheduler: "karras".into(),
            clip_skip: 2,
            hires_enabled: true,
            hires_upscaler: "4x-AnimeSharp".into(),
            hires_scale: 1.5,
            hires_steps: 14,
            hires_denoise: 0.45,
            face_fix_enabled: true,
            hand_fix_enabled: true,
            model_name: String::new(),
            loras: Vec::new(),
            seed: -1,
        },
    ]
}

impl AppConfig {
    pub fn resolve_base_dir() -> PathBuf {
        if let Ok(cwd) = std::env::current_dir() {
            if cwd.join("engine").join("sd-server.exe").exists() {
                return cwd;
            }
            if let Some(parent) = cwd.parent() {
                if parent.join("engine").join("sd-server.exe").exists() {
                    return parent.to_path_buf();
                }
            }
        }
        if let Ok(exe) = std::env::current_exe() {
            if let Some(dir) = exe.parent() {
                if dir.join("engine").join("sd-server.exe").exists() {
                    return dir.to_path_buf();
                }
                for ancestor in dir.ancestors().take(4) {
                    if ancestor.join("engine").join("sd-server.exe").exists() {
                        return ancestor.to_path_buf();
                    }
                }
                return dir.to_path_buf();
            }
        }
        PathBuf::from(".")
    }

    pub fn config_path() -> PathBuf {
        Self::resolve_base_dir().join("sngtoo.json")
    }

    pub fn detectors_dir(&self) -> PathBuf {
        PathBuf::from(&self.engine_dir).join("detectors")
    }

    pub fn default_config() -> Self {
        let base = Self::resolve_base_dir();
        let engine_dir = base.join("engine").to_string_lossy().to_string();
        let output_dir = base.join("outputs").to_string_lossy().to_string();

        let mut model_dirs = Vec::new();
        for candidate in [r"E:\Projects\ComfyUI\models", r"F:\models"] {
            if Path::new(candidate).exists() {
                model_dirs.push(candidate.to_string());
            }
        }
        if model_dirs.is_empty() {
            model_dirs.push(base.join("models").to_string_lossy().to_string());
        }

        let upscaler_dir = if Path::new(r"E:\Projects\ComfyUI\models\upscale_models").exists() {
            r"E:\Projects\ComfyUI\models\upscale_models".to_string()
        } else {
            String::new()
        };

        let embd_dir = model_dirs
            .iter()
            .map(|d| Path::new(d).join("embeddings"))
            .find(|p| p.exists())
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();

        Self {
            engine_dir,
            model_dirs,
            upscaler_dir,
            embd_dir,
            output_dir,
            filename_template: default_filename_template(),
            save_intermediate_images: false,
            language: default_language(),
            ui_scale: default_ui_scale(),
            port: 17860,
            mcp_enabled: true,
            mcp_port: 17861,
            extra_args: Vec::new(),
            offload_to_cpu: false,
            vae_on_cpu: false,
            clip_on_cpu: false,
            flash_attn: true,
            vae_tiling: false,
            presets: default_presets(),
            lora_favorites: Vec::new(),
            lora_recent: Vec::new(),
            lora_covers: HashMap::new(),
            civitai_enabled: true,
        }
    }

    pub fn load() -> Self {
        let base = Self::resolve_base_dir();
        let path = Self::config_path();
        if let Ok(content) = std::fs::read_to_string(&path) {
            if let Ok(mut cfg) = serde_json::from_str::<Self>(&content) {
                let mut healed = false;
                if !Path::new(&cfg.engine_dir).join("sd-server.exe").exists() {
                    let fallback = base.join("engine");
                    if fallback.join("sd-server.exe").exists() {
                        cfg.engine_dir = fallback.to_string_lossy().to_string();
                        healed = true;
                    }
                }
                if !Path::new(&cfg.output_dir).exists()
                    && !cfg.output_dir.starts_with(&base.to_string_lossy().to_string())
                {
                    cfg.output_dir = base.join("outputs").to_string_lossy().to_string();
                    healed = true;
                }
                if cfg.upscaler_dir.is_empty()
                    && Path::new(r"E:\Projects\ComfyUI\models\upscale_models").exists()
                {
                    cfg.upscaler_dir = r"E:\Projects\ComfyUI\models\upscale_models".to_string();
                }
                if cfg.embd_dir.is_empty() {
                    if let Some(found) = cfg
                        .model_dirs
                        .iter()
                        .map(|d| Path::new(d).join("embeddings"))
                        .find(|p| p.exists())
                    {
                        cfg.embd_dir = found.to_string_lossy().to_string();
                    }
                }
                if cfg.presets.is_empty() {
                    cfg.presets = default_presets();
                }
                if healed {
                    let _ = cfg.save();
                }
                return cfg;
            }
        }
        let cfg = Self::default_config();
        let _ = cfg.save();
        cfg
    }

    pub fn save(&self) -> Result<(), String> {
        let path = Self::config_path();
        let json = serde_json::to_string_pretty(self).map_err(|e| e.to_string())?;
        std::fs::write(&path, json).map_err(|e| format!("Failed to write {}: {e}", path.display()))
    }
}
