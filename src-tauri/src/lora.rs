use crate::config::AppConfig;
use base64::Engine as _;
use chrono::{DateTime, Local};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::hash::{Hash, Hasher};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const MAX_SAFETENSORS_HEADER: u64 = 64 * 1024 * 1024;
const MAX_TRIGGERS: usize = 8;
const THUMB_MAX: u32 = 384;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoraEntry {
    pub name: String,
    /// Path sent back to the engine in generation payloads (kept compatible
    /// with `capabilities.loras[].path` when available).
    pub path: String,
    #[serde(default)]
    pub display_path: String,
    #[serde(default)]
    pub relative_path: String,
    #[serde(default)]
    pub folder: String,
    /// "anima" | "illustrious" | "sdxl" | "sd1" | "unknown"
    #[serde(default = "unknown_base_model")]
    pub base_model: String,
    #[serde(default)]
    pub size_bytes: u64,
    #[serde(default)]
    pub modified: String,
    #[serde(default)]
    pub modified_ts: u64,
    #[serde(default)]
    pub triggers: Vec<String>,
    #[serde(default)]
    pub output_name: Option<String>,
    #[serde(default)]
    pub has_thumbnail: bool,
    #[serde(default)]
    pub thumbnail_source: Option<String>,
    #[serde(default)]
    pub missing: bool,
    #[serde(default)]
    pub favorite: bool,
    #[serde(default)]
    pub last_used: Option<u64>,
}

fn unknown_base_model() -> String {
    "unknown".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct LoraIndex {
    pub entries: Vec<LoraEntry>,
    pub scanned_at: String,
    #[serde(default)]
    pub from_cache: bool,
    #[serde(default)]
    pub roots: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct LoraIndexCache {
    #[serde(default)]
    entries: Vec<LoraEntry>,
}

pub fn normalize_key(path: &str) -> String {
    path.trim().replace('\\', "/").to_lowercase()
}

fn cache_dir() -> PathBuf {
    AppConfig::resolve_base_dir().join("cache")
}

fn index_cache_path() -> PathBuf {
    cache_dir().join("lora_index.json")
}

fn thumbs_cache_dir() -> PathBuf {
    cache_dir().join("lora_thumbs")
}

pub fn lora_roots(model_dirs: &[String]) -> Vec<PathBuf> {
    let mut roots = Vec::new();
    let mut seen = HashSet::new();
    for dir in model_dirs {
        let base = Path::new(dir);
        let mut candidates = vec![base.join("loras")];
        if base
            .file_name()
            .and_then(|n| n.to_str())
            .map(|n| n.eq_ignore_ascii_case("loras"))
            .unwrap_or(false)
        {
            candidates.push(base.to_path_buf());
        }
        for cand in candidates {
            if cand.is_dir() {
                let key = normalize_key(&cand.to_string_lossy());
                if seen.insert(key) {
                    roots.push(cand);
                }
            }
        }
    }
    roots
}

fn load_cache() -> HashMap<String, LoraEntry> {
    let path = index_cache_path();
    let mut map = HashMap::new();
    if let Ok(text) = std::fs::read_to_string(&path) {
        if let Ok(cache) = serde_json::from_str::<LoraIndexCache>(&text) {
            for entry in cache.entries {
                let key = normalize_key(&entry.path);
                map.insert(key, entry);
            }
        }
    }
    map
}

fn save_cache(entries: &[LoraEntry]) {
    let path = index_cache_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let cache = LoraIndexCache {
        entries: entries.to_vec(),
    };
    if let Ok(json) = serde_json::to_string_pretty(&cache) {
        let _ = std::fs::write(path, json);
    }
}

fn collect_safetensors(dir: &Path, root: &Path, depth: usize, out: &mut Vec<(PathBuf, String)>) {
    if depth > 10 {
        return;
    }
    let Ok(read_dir) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in read_dir.flatten() {
        let path = entry.path();
        let Ok(ft) = entry.file_type() else { continue };
        if ft.is_dir() {
            collect_safetensors(&path, root, depth + 1, out);
        } else if ft.is_file() {
            let is_lora = path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.eq_ignore_ascii_case("safetensors"))
                .unwrap_or(false);
            if is_lora {
                let rel = path
                    .strip_prefix(root)
                    .unwrap_or(&path)
                    .to_string_lossy()
                    .replace('\\', "/");
                out.push((path, rel));
            }
        }
    }
}

pub fn resolve_lora_path(cfg: &AppConfig, lora_path: &str) -> Option<PathBuf> {
    let direct = PathBuf::from(lora_path);
    if direct.is_file() {
        return Some(direct);
    }
    let roots = lora_roots(&cfg.model_dirs);
    resolve_engine_path(lora_path, &roots)
}

fn resolve_engine_path(raw: &str, roots: &[PathBuf]) -> Option<PathBuf> {
    let p = Path::new(raw);
    if p.is_file() {
        return Some(p.to_path_buf());
    }
    for root in roots {
        let joined = root.join(raw);
        if joined.is_file() {
            return Some(joined);
        }
    }
    None
}

fn file_info(path: &Path) -> (u64, u64, String) {
    let meta = std::fs::metadata(path).ok();
    let size = meta.as_ref().map(|m| m.len()).unwrap_or(0);
    let mtime = meta
        .as_ref()
        .and_then(|m| m.modified().ok())
        .unwrap_or(SystemTime::UNIX_EPOCH);
    let ts = mtime
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let date = DateTime::<Local>::from(mtime).format("%Y-%m-%d").to_string();
    (size, ts, date)
}

fn read_safetensors_metadata(path: &Path) -> HashMap<String, String> {
    let mut out = HashMap::new();
    let Ok(mut file) = File::open(path) else {
        return out;
    };
    let mut len_buf = [0u8; 8];
    if file.read_exact(&mut len_buf).is_err() {
        return out;
    }
    let len = u64::from_le_bytes(len_buf);
    if len == 0 || len > MAX_SAFETENSORS_HEADER {
        return out;
    }
    let mut buf = vec![0u8; len as usize];
    if file.read_exact(&mut buf).is_err() {
        return out;
    }
    let Ok(value) = serde_json::from_slice::<Value>(&buf) else {
        return out;
    };
    if let Some(obj) = value.get("__metadata__").and_then(|m| m.as_object()) {
        for (k, v) in obj {
            let s = match v {
                Value::String(s) => s.clone(),
                other => other.to_string(),
            };
            out.insert(k.clone(), s);
        }
    }
    out
}

fn split_trigger_list(raw: &str) -> Vec<String> {
    raw.split(|c| c == ',' || c == '\n' || c == ';')
        .map(|s| s.trim().trim_matches('"').trim().to_string())
        .filter(|s| !s.is_empty())
        .collect()
}

fn derive_triggers(meta: &HashMap<String, String>) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    let mut seen = HashSet::new();

    let push = |tag: String, out: &mut Vec<String>, seen: &mut HashSet<String>| {
        let key = tag.to_lowercase();
        if tag.is_empty() || tag.len() > 80 || !seen.insert(key) {
            return;
        }
        out.push(tag);
    };

    for key in [
        "ss_trigger_words",
        "modelspec.trigger_phrase",
        "trigger_words",
        "ss_activation_text",
    ] {
        if let Some(raw) = meta.get(key) {
            for tag in split_trigger_list(raw) {
                push(tag, &mut out, &mut seen);
            }
        }
    }

    if let Some(raw) = meta.get("ss_tag_frequency") {
        if let Ok(value) = serde_json::from_str::<Value>(raw) {
            let mut counts: HashMap<String, u64> = HashMap::new();
            if let Some(obj) = value.as_object() {
                for group in obj.values() {
                    if let Some(tags) = group.as_object() {
                        for (tag, count) in tags {
                            let n = count.as_u64().unwrap_or(0);
                            *counts.entry(tag.clone()).or_insert(0) += n;
                        }
                    }
                }
            }
            let mut ranked: Vec<(String, u64)> = counts.into_iter().collect();
            ranked.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
            for (tag, _) in ranked {
                push(tag, &mut out, &mut seen);
                if out.len() >= MAX_TRIGGERS {
                    break;
                }
            }
        }
    }

    out.truncate(MAX_TRIGGERS);
    out
}

fn detect_base_model(meta: &HashMap<String, String>, name_hint: &str) -> String {
    let hint = name_hint.to_lowercase();
    let mut meta_hint = String::new();
    for key in [
        "ss_base_model_version",
        "modelspec.architecture",
        "ss_sd_model_name",
        "ss_network_args",
    ] {
        if let Some(v) = meta.get(key) {
            meta_hint.push(' ');
            meta_hint.push_str(&v.to_lowercase());
        }
    }
    let both = format!("{hint} {meta_hint}");

    if both.contains("anima") || hint.contains("am29") || hint.contains("anima29") {
        return "anima".to_string();
    }
    if both.contains("illustrious") || hint.contains("ilxl") {
        return "illustrious".to_string();
    }
    if both.contains("pony") || both.contains("sdxl") || both.contains("stable-diffusion-xl") {
        return "sdxl".to_string();
    }
    if both.contains("sd_v1") || both.contains("stable-diffusion-v1") || both.contains("sd1") {
        return "sd1".to_string();
    }
    "unknown".to_string()
}

fn find_sidecar(path: &Path) -> Option<PathBuf> {
    let dir = path.parent()?;
    let stem = path.file_stem()?.to_string_lossy();
    for suffix in [
        "preview.png",
        "preview.jpg",
        "preview.jpeg",
        "preview.webp",
        "png",
        "jpg",
        "jpeg",
        "webp",
    ] {
        let cand = dir.join(format!("{stem}.{suffix}"));
        if cand.is_file() {
            return Some(cand);
        }
    }
    None
}

fn metadata_preview(meta: &HashMap<String, String>) -> Option<String> {
    for (key, value) in meta {
        let lower = key.to_lowercase();
        if !(lower.contains("preview") || lower.contains("thumbnail") || lower.contains("cover")) {
            continue;
        }
        let trimmed = value.trim();
        if trimmed.len() < 64 {
            continue;
        }
        let payload = trimmed
            .strip_prefix("data:")
            .and_then(|rest| rest.split_once(',').map(|(_, d)| d))
            .unwrap_or(trimmed);
        if let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(payload) {
            if image::load_from_memory(&bytes).is_ok() {
                return Some(trimmed.to_string());
            }
        }
    }
    None
}

fn refresh_entry_metadata(
    entry: &mut LoraEntry,
    fs_path: &Path,
    cached: Option<&LoraEntry>,
) {
    let (size, ts, date) = file_info(fs_path);
    let unchanged = cached
        .map(|c| c.size_bytes == size && c.modified_ts == ts)
        .unwrap_or(false);
    entry.size_bytes = size;
    entry.modified_ts = ts;
    entry.modified = date;

    if unchanged {
        if let Some(c) = cached {
            entry.base_model = c.base_model.clone();
            entry.triggers = c.triggers.clone();
            entry.output_name = c.output_name.clone();
            entry.has_thumbnail = c.has_thumbnail;
            entry.thumbnail_source = c.thumbnail_source.clone();
        }
        return;
    }

    let meta = read_safetensors_metadata(fs_path);
    entry.base_model = detect_base_model(&meta, &format!("{} {}", entry.name, entry.path));
    entry.triggers = derive_triggers(&meta);
    entry.output_name = meta.get("ss_output_name").cloned();
    let sidecar = find_sidecar(fs_path);
    let has_meta_preview = sidecar.is_none() && metadata_preview(&meta).is_some();
    entry.has_thumbnail = sidecar.is_some() || has_meta_preview;
    entry.thumbnail_source = if sidecar.is_some() {
        Some("sidecar".to_string())
    } else if has_meta_preview {
        Some("metadata".to_string())
    } else {
        None
    };
}

pub fn build_index(cfg: &AppConfig, engine_loras: &[Value], force: bool) -> LoraIndex {
    let roots = lora_roots(&cfg.model_dirs);
    let cached = load_cache();
    let favorites: HashSet<String> = cfg
        .lora_favorites
        .iter()
        .map(|p| normalize_key(p))
        .collect();
    let recent_map: HashMap<String, u64> = cfg
        .lora_recent
        .iter()
        .map(|r| (normalize_key(&r.path), r.used_at))
        .collect();

    // key = normalized absolute filesystem path
    let mut by_fs_path: HashMap<String, (LoraEntry, PathBuf, Option<String>)> = HashMap::new();

    // 1. Filesystem scan of each loras/ root.
    let mut scanned: Vec<(PathBuf, String, PathBuf)> = Vec::new();
    for root in &roots {
        let mut found = Vec::new();
        collect_safetensors(root, root, 0, &mut found);
        for (path, rel) in found {
            scanned.push((path, rel, root.clone()));
        }
    }
    for (fs_path, rel, _root) in scanned {
        let key = normalize_key(&fs_path.to_string_lossy());
        if by_fs_path.contains_key(&key) {
            continue;
        }
        let name = fs_path
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| rel.clone());
        let folder = rel
            .rsplit_once('/')
            .map(|(f, _)| f.to_string())
            .unwrap_or_default();
        let mut entry = LoraEntry {
            name,
            // LoRA selection paths are relative to the loras/ root, matching
            // what the engine reports in capabilities.
            path: rel.clone(),
            display_path: rel.clone(),
            relative_path: rel.clone(),
            folder,
            base_model: unknown_base_model(),
            size_bytes: 0,
            modified: String::new(),
            modified_ts: 0,
            triggers: Vec::new(),
            output_name: None,
            has_thumbnail: false,
            thumbnail_source: None,
            missing: false,
            favorite: false,
            last_used: None,
        };
        let cached_entry = if force {
            None
        } else {
            cached
                .get(&key)
                .or_else(|| cached.get(&normalize_key(&rel)))
        };
        refresh_entry_metadata(&mut entry, &fs_path, cached_entry);
        by_fs_path.insert(key, (entry, fs_path, None));
    }

    // 2. Engine capabilities entries (authoritative path/name/display_path).
    for value in engine_loras {
        let Some(path_str) = value.get("path").and_then(|v| v.as_str()) else {
            continue;
        };
        if path_str.trim().is_empty() {
            continue;
        }
        let resolved = resolve_engine_path(path_str, &roots);
        let fs_path = match resolved.clone() {
            Some(p) => p,
            None => PathBuf::from(path_str),
        };
        let key = normalize_key(&fs_path.to_string_lossy());
        let engine_name = value
            .get("name")
            .and_then(|v| v.as_str())
            .map(String::from)
            .unwrap_or_else(|| {
                fs_path
                    .file_stem()
                    .map(|s| s.to_string_lossy().to_string())
                    .unwrap_or_else(|| path_str.to_string())
            });
        let engine_display = value
            .get("display_path")
            .and_then(|v| v.as_str())
            .map(String::from)
            .unwrap_or_else(|| engine_name.clone());

        let mut rel = engine_display.replace('\\', "/");
        if let Some(root) = roots.iter().find(|r| fs_path.starts_with(r)) {
            if let Ok(stripped) = fs_path.strip_prefix(root) {
                rel = stripped.to_string_lossy().replace('\\', "/");
            }
        }
        let folder = rel
            .rsplit_once('/')
            .map(|(f, _)| f.to_string())
            .unwrap_or_default();

        let exists = fs_path.is_file();
        let mut entry = LoraEntry {
            name: engine_name,
            path: path_str.to_string(),
            display_path: engine_display,
            relative_path: rel.clone(),
            folder,
            base_model: unknown_base_model(),
            size_bytes: 0,
            modified: String::new(),
            modified_ts: 0,
            triggers: Vec::new(),
            output_name: None,
            has_thumbnail: false,
            thumbnail_source: None,
            missing: !exists,
            favorite: false,
            last_used: None,
        };
        let cached_entry = if force {
            None
        } else {
            cached
                .get(&key)
                .or_else(|| cached.get(&normalize_key(&rel)))
        };
        if exists {
            refresh_entry_metadata(&mut entry, &fs_path, cached_entry);
        } else if let Some(c) = cached_entry {
            entry.base_model = c.base_model.clone();
            entry.triggers = c.triggers.clone();
            entry.output_name = c.output_name.clone();
            entry.has_thumbnail = c.has_thumbnail;
            entry.thumbnail_source = c.thumbnail_source.clone();
            entry.size_bytes = c.size_bytes;
            entry.modified = c.modified.clone();
            entry.modified_ts = c.modified_ts;
        }
        by_fs_path.insert(key, (entry, fs_path, Some(path_str.to_string())));
    }

    // 3. Cached entries that disappeared from disk -> keep flagged as missing.
    let existing_rel: HashSet<String> = by_fs_path
        .values()
        .map(|(e, _, _)| normalize_key(&e.relative_path))
        .collect();
    let existing_paths: HashSet<String> = by_fs_path
        .values()
        .map(|(e, _, _)| normalize_key(&e.path))
        .collect();
    for (key, cached_entry) in &cached {
        if by_fs_path.contains_key(key)
            || existing_paths.contains(key)
            || existing_rel.contains(&normalize_key(&cached_entry.relative_path))
        {
            continue;
        }
        let mut entry = cached_entry.clone();
        entry.missing = true;
        by_fs_path.insert(key.clone(), (entry, PathBuf::from(&cached_entry.path), None));
    }

    let mut entries: Vec<LoraEntry> = by_fs_path
        .into_values()
        .map(|(mut entry, _fs_path, _engine_path)| {
            let path_key = normalize_key(&entry.path);
            let rel_key = normalize_key(&entry.relative_path);
            entry.favorite = favorites.contains(&path_key) || favorites.contains(&rel_key);
            entry.last_used = recent_map
                .get(&path_key)
                .or_else(|| recent_map.get(&rel_key))
                .copied();
            entry
        })
        .collect();

    entries.sort_by(|a, b| {
        a.missing
            .cmp(&b.missing)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    let cache_entries: Vec<LoraEntry> = entries
        .iter()
        .map(|e| {
            let mut c = e.clone();
            c.favorite = false;
            c.last_used = None;
            c
        })
        .collect();
    save_cache(&cache_entries);

    LoraIndex {
        entries,
        scanned_at: Local::now().to_rfc3339(),
        from_cache: false,
        roots: roots.iter().map(|r| r.to_string_lossy().to_string()).collect(),
    }
}

fn thumbnail_cache_key(source: &Path, kind: &str) -> String {
    let mut hasher = std::collections::hash_map::DefaultHasher::new();
    source.to_string_lossy().hash(&mut hasher);
    kind.hash(&mut hasher);
    if let Ok(meta) = std::fs::metadata(source) {
        meta.len().hash(&mut hasher);
        if let Ok(mtime) = meta.modified() {
            if let Ok(d) = mtime.duration_since(UNIX_EPOCH) {
                d.as_secs().hash(&mut hasher);
            }
        }
    }
    format!("{:016x}.jpg", hasher.finish())
}

fn encode_thumbnail(bytes: &[u8]) -> Option<Vec<u8>> {
    let img = image::load_from_memory(bytes).ok()?;
    let thumb = img.thumbnail(THUMB_MAX, THUMB_MAX);
    let mut buf = Vec::new();
    let mut encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut buf, 82);
    encoder.encode_image(&thumb).ok()?;
    Some(buf)
}

fn cached_or_encode(source: &Path, kind: &str, raw: &[u8]) -> Option<String> {
    let dir = thumbs_cache_dir();
    let _ = std::fs::create_dir_all(&dir);
    let cache_file = dir.join(thumbnail_cache_key(source, kind));
    let bytes = if cache_file.is_file() {
        std::fs::read(&cache_file).ok()?
    } else {
        let encoded = encode_thumbnail(raw)?;
        if let Ok(mut f) = File::create(&cache_file) {
            let _ = f.write_all(&encoded);
        }
        encoded
    };
    Some(format!(
        "data:image/jpeg;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    ))
}

/// Returns a JPEG data URL for the best available LoRA thumbnail, or None when
/// no cover/sidecar/metadata preview exists.
pub fn get_thumbnail_data_url(cfg: &AppConfig, lora_path: &str) -> Option<String> {
    // Engine capabilities report LoRA paths relative to a loras/ root; resolve
    // them to the real file before looking for sidecar/metadata previews.
    let resolved = resolve_lora_path(cfg, lora_path)?;
    let lora = resolved.as_path();
    let key = normalize_key(lora_path);

    // 1. User-specified cover override.
    if let Some(cover) = cfg.lora_covers.get(&key).or_else(|| {
        cfg.lora_covers
            .iter()
            .find(|(k, _)| normalize_key(k) == key)
            .map(|(_, v)| v)
    }) {
        let cover_path = Path::new(cover);
        if cover_path.is_file() {
            if let Ok(bytes) = std::fs::read(cover_path) {
                if let Some(url) = cached_or_encode(cover_path, "cover", &bytes) {
                    return Some(url);
                }
            }
        }
    }

    // 2. Sidecar preview next to the safetensors file.
    if let Some(sidecar) = find_sidecar(lora) {
        if let Ok(bytes) = std::fs::read(&sidecar) {
            if let Some(url) = cached_or_encode(&sidecar, "sidecar", &bytes) {
                return Some(url);
            }
        }
    }

    // 3. Training preview embedded in safetensors metadata.
    let meta = read_safetensors_metadata(lora);
    if let Some(raw) = metadata_preview(&meta) {
        let payload = raw
            .strip_prefix("data:")
            .and_then(|rest| rest.split_once(',').map(|(_, d)| d))
            .unwrap_or(&raw);
        if let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(payload) {
            if let Some(url) = cached_or_encode(lora, "metadata", &bytes) {
                return Some(url);
            }
        }
    }
    None
}

pub fn record_recent(cfg: &mut AppConfig, paths: &[String]) {
    if paths.is_empty() {
        return;
    }
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    for path in paths {
        let key = normalize_key(path);
        cfg.lora_recent
            .retain(|r| normalize_key(&r.path) != key);
        cfg.lora_recent.insert(
            0,
            crate::config::LoraRecent {
                path: path.clone(),
                used_at: now,
            },
        );
    }
    cfg.lora_recent.truncate(50);
}
