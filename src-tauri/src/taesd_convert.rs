//! Converts ComfyUI split TAESD `.pth` files (`*_decoder.pth` + optional `*_encoder.pth`)
//! into HuggingFace Diffusers `.safetensors` files compatible with `stable-diffusion.cpp`.
//!
//! ComfyUI stores madebyollin's raw PyTorch `nn.Sequential` state dicts where the decoder
//! starts with `Clamp()` at index 0 (`1.weight` .. `19.bias`). `stable-diffusion.cpp`
//! expects diffusers `AutoencoderTiny` tensor names (`decoder.layers.0.weight` .. `18.bias`
//! and `encoder.layers.0.weight` .. `14.bias`).

use serde_json::{json, Map, Value};
use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::SystemTime;

static TMP_COUNTER: AtomicU64 = AtomicU64::new(0);

#[derive(Clone, Debug)]
struct TensorData {
    dtype: &'static str,
    shape: Vec<usize>,
    bytes: Vec<u8>,
}

/// Minimal bounds-checked reader for uncompressed (`ZIP_STORED`, method 0) ZIP archives,
/// which is the format PyTorch `torch.save` produces.
fn read_stored_zip(data: &[u8]) -> Result<HashMap<String, Vec<u8>>, String> {
    if data.len() < 22 {
        return Err("File too small to be a ZIP archive".into());
    }
    // Locate End of Central Directory (EOCD) signature 0x06054b50 from the tail.
    let min_eocd = data.len().saturating_sub(65_557);
    let mut eocd_pos = None;
    let mut i = data.len() - 22;
    loop {
        if data[i..i + 4] == [0x50, 0x4b, 0x05, 0x06] {
            eocd_pos = Some(i);
            break;
        }
        if i <= min_eocd {
            break;
        }
        i -= 1;
    }
    let eocd = eocd_pos.ok_or_else(|| "ZIP EOCD header not found".to_string())?;
    let total_entries = u16::from_le_bytes([data[eocd + 10], data[eocd + 11]]) as usize;
    let cd_offset = u32::from_le_bytes([
        data[eocd + 16],
        data[eocd + 17],
        data[eocd + 18],
        data[eocd + 19],
    ]) as usize;

    let mut entries = HashMap::with_capacity(total_entries);
    let mut pos = cd_offset;
    for _ in 0..total_entries {
        if pos + 46 > data.len() || data[pos..pos + 4] != [0x50, 0x4b, 0x01, 0x02] {
            return Err("Invalid ZIP central directory entry".into());
        }
        let method = u16::from_le_bytes([data[pos + 10], data[pos + 11]]);
        let comp_size = u32::from_le_bytes([
            data[pos + 20],
            data[pos + 21],
            data[pos + 22],
            data[pos + 23],
        ]) as usize;
        let name_len = u16::from_le_bytes([data[pos + 28], data[pos + 29]]) as usize;
        let extra_len = u16::from_le_bytes([data[pos + 30], data[pos + 31]]) as usize;
        let comment_len = u16::from_le_bytes([data[pos + 32], data[pos + 33]]) as usize;
        let local_offset = u32::from_le_bytes([
            data[pos + 42],
            data[pos + 43],
            data[pos + 44],
            data[pos + 45],
        ]) as usize;

        if pos + 46 + name_len > data.len() {
            return Err("Truncated ZIP entry name".into());
        }
        let name = String::from_utf8_lossy(&data[pos + 46..pos + 46 + name_len]).to_string();
        pos += 46 + name_len + extra_len + comment_len;

        if name.ends_with('/') {
            continue;
        }
        if method != 0 {
            return Err(format!(
                "Unsupported ZIP compression method {method} for '{name}'"
            ));
        }

        if local_offset + 30 > data.len()
            || data[local_offset..local_offset + 4] != [0x50, 0x4b, 0x03, 0x04]
        {
            return Err(format!("Invalid ZIP local header for '{name}'"));
        }
        let l_name_len =
            u16::from_le_bytes([data[local_offset + 26], data[local_offset + 27]]) as usize;
        let l_extra_len =
            u16::from_le_bytes([data[local_offset + 28], data[local_offset + 29]]) as usize;
        let data_start = local_offset + 30 + l_name_len + l_extra_len;
        let data_end = data_start
            .checked_add(comp_size)
            .ok_or_else(|| "ZIP entry size overflow".to_string())?;
        if data_end > data.len() {
            return Err(format!("Truncated ZIP payload for '{name}'"));
        }
        entries.insert(name, data[data_start..data_end].to_vec());
    }
    Ok(entries)
}

#[derive(Clone, Debug)]
enum PyVal {
    Mark,
    None,
    Bool,
    Int(i64),
    Str(String),
    Global(String),
    Tuple(Vec<PyVal>),
    List(Vec<PyVal>),
    Dict(Vec<(String, PyVal)>),
    PersId(Box<PyVal>),
    Tensor(TensorData),
    Opaque,
}

fn storage_dtype(global_name: &str) -> Option<(&'static str, usize)> {
    match global_name {
        "torch FloatStorage" => Some(("F32", 4)),
        "torch HalfStorage" => Some(("F16", 2)),
        "torch BFloat16Storage" => Some(("BF16", 2)),
        "torch DoubleStorage" => Some(("F64", 8)),
        _ => None,
    }
}

fn parse_signed_le(bytes: &[u8]) -> i64 {
    if bytes.is_empty() {
        return 0;
    }
    let neg = (bytes[bytes.len() - 1] & 0x80) != 0;
    let mut acc: i64 = if neg { -1 } else { 0 };
    for &b in bytes.iter().rev() {
        acc = (acc << 8) | (b as i64);
    }
    acc
}

fn extract_pth_tensors(path: &Path) -> Result<BTreeMap<String, TensorData>, String> {
    let raw_zip = fs::read(path).map_err(|e| format!("Failed to read {}: {e}", path.display()))?;
    let zip_entries = read_stored_zip(&raw_zip)?;

    let pkl_name = zip_entries
        .keys()
        .find(|k| k.ends_with("data.pkl"))
        .cloned()
        .ok_or_else(|| format!("No data.pkl found inside {}", path.display()))?;
    let prefix = &pkl_name[..pkl_name.len() - "data.pkl".len()];
    let pkl = zip_entries
        .get(&pkl_name)
        .ok_or_else(|| "Missing data.pkl bytes".to_string())?;

    let mut stack: Vec<PyVal> = Vec::new();
    let mut memo: HashMap<usize, PyVal> = HashMap::new();
    let mut pos: usize = 0;

    let read_line = |buf: &[u8], p: &mut usize| -> Result<String, String> {
        let start = *p;
        while *p < buf.len() && buf[*p] != b'\n' {
            *p += 1;
        }
        if *p >= buf.len() {
            return Err("Unexpected EOF reading pickle line".into());
        }
        let s = String::from_utf8_lossy(&buf[start..*p]).trim_end_matches('\r').to_string();
        *p += 1;
        Ok(s)
    };

    let pop_mark = |st: &mut Vec<PyVal>| -> Result<Vec<PyVal>, String> {
        let idx = st
            .iter()
            .rposition(|v| matches!(v, PyVal::Mark))
            .ok_or_else(|| "Pickle MARK not found on stack".to_string())?;
        let items = st.split_off(idx + 1);
        st.pop(); // remove Mark
        Ok(items)
    };

    while pos < pkl.len() {
        let op = pkl[pos];
        pos += 1;
        match op {
            // PROTO
            0x80 => {
                if pos >= pkl.len() {
                    return Err("Truncated PROTO".into());
                }
                pos += 1;
            }
            // FRAME
            0x95 => {
                if pos + 8 > pkl.len() {
                    return Err("Truncated FRAME".into());
                }
                pos += 8;
            }
            // MARK
            b'(' => stack.push(PyVal::Mark),
            // STOP
            b'.' => break,
            // NONE
            b'N' => stack.push(PyVal::None),
            // NEWTRUE / NEWFALSE
            0x88 | 0x89 => stack.push(PyVal::Bool),
            // BININT1
            b'K' => {
                if pos >= pkl.len() {
                    return Err("Truncated BININT1".into());
                }
                stack.push(PyVal::Int(pkl[pos] as i64));
                pos += 1;
            }
            // BININT2
            b'M' => {
                if pos + 2 > pkl.len() {
                    return Err("Truncated BININT2".into());
                }
                let v = u16::from_le_bytes([pkl[pos], pkl[pos + 1]]) as i64;
                pos += 2;
                stack.push(PyVal::Int(v));
            }
            // BININT
            b'J' => {
                if pos + 4 > pkl.len() {
                    return Err("Truncated BININT".into());
                }
                let v = i32::from_le_bytes([pkl[pos], pkl[pos + 1], pkl[pos + 2], pkl[pos + 3]])
                    as i64;
                pos += 4;
                stack.push(PyVal::Int(v));
            }
            // LONG1
            0x8a => {
                if pos >= pkl.len() {
                    return Err("Truncated LONG1".into());
                }
                let n = pkl[pos] as usize;
                pos += 1;
                if pos + n > pkl.len() {
                    return Err("Truncated LONG1 bytes".into());
                }
                stack.push(PyVal::Int(parse_signed_le(&pkl[pos..pos + n])));
                pos += n;
            }
            // LONG4
            0x8b => {
                if pos + 4 > pkl.len() {
                    return Err("Truncated LONG4".into());
                }
                let n = i32::from_le_bytes([pkl[pos], pkl[pos + 1], pkl[pos + 2], pkl[pos + 3]])
                    .max(0) as usize;
                pos += 4;
                if pos + n > pkl.len() {
                    return Err("Truncated LONG4 bytes".into());
                }
                stack.push(PyVal::Int(parse_signed_le(&pkl[pos..pos + n])));
                pos += n;
            }
            // BINUNICODE / BINSTRING
            b'X' | b'T' => {
                if pos + 4 > pkl.len() {
                    return Err("Truncated BINUNICODE".into());
                }
                let n = u32::from_le_bytes([pkl[pos], pkl[pos + 1], pkl[pos + 2], pkl[pos + 3]])
                    as usize;
                pos += 4;
                if pos + n > pkl.len() {
                    return Err("Truncated BINUNICODE payload".into());
                }
                let s = String::from_utf8_lossy(&pkl[pos..pos + n]).to_string();
                pos += n;
                stack.push(PyVal::Str(s));
            }
            // SHORT_BINUNICODE / SHORT_BINSTRING
            0x8c | b'U' => {
                if pos >= pkl.len() {
                    return Err("Truncated SHORT_BINUNICODE".into());
                }
                let n = pkl[pos] as usize;
                pos += 1;
                if pos + n > pkl.len() {
                    return Err("Truncated SHORT_BINUNICODE payload".into());
                }
                let s = String::from_utf8_lossy(&pkl[pos..pos + n]).to_string();
                pos += n;
                stack.push(PyVal::Str(s));
            }
            // GLOBAL
            b'c' => {
                let module = read_line(pkl, &mut pos)?;
                let name = read_line(pkl, &mut pos)?;
                stack.push(PyVal::Global(format!("{module} {name}")));
            }
            // STACK_GLOBAL
            0x93 => {
                let name = match stack.pop() {
                    Some(PyVal::Str(s)) => s,
                    _ => return Err("Invalid STACK_GLOBAL name".into()),
                };
                let module = match stack.pop() {
                    Some(PyVal::Str(s)) => s,
                    _ => return Err("Invalid STACK_GLOBAL module".into()),
                };
                stack.push(PyVal::Global(format!("{module} {name}")));
            }
            // EMPTY_TUPLE / EMPTY_DICT / EMPTY_LIST
            b')' => stack.push(PyVal::Tuple(Vec::new())),
            b'}' => stack.push(PyVal::Dict(Vec::new())),
            b']' => stack.push(PyVal::List(Vec::new())),
            // TUPLE / TUPLE1 / TUPLE2 / TUPLE3
            b't' => {
                let items = pop_mark(&mut stack)?;
                stack.push(PyVal::Tuple(items));
            }
            0x85 => {
                let a = stack.pop().ok_or("Stack underflow on TUPLE1")?;
                stack.push(PyVal::Tuple(vec![a]));
            }
            0x86 => {
                let b = stack.pop().ok_or("Stack underflow on TUPLE2")?;
                let a = stack.pop().ok_or("Stack underflow on TUPLE2")?;
                stack.push(PyVal::Tuple(vec![a, b]));
            }
            0x87 => {
                let c = stack.pop().ok_or("Stack underflow on TUPLE3")?;
                let b = stack.pop().ok_or("Stack underflow on TUPLE3")?;
                let a = stack.pop().ok_or("Stack underflow on TUPLE3")?;
                stack.push(PyVal::Tuple(vec![a, b, c]));
            }
            // BINPUT / LONG_BINPUT / MEMOIZE
            b'q' => {
                if pos >= pkl.len() {
                    return Err("Truncated BINPUT".into());
                }
                let idx = pkl[pos] as usize;
                pos += 1;
                if let Some(top) = stack.last() {
                    memo.insert(idx, top.clone());
                }
            }
            b'r' => {
                if pos + 4 > pkl.len() {
                    return Err("Truncated LONG_BINPUT".into());
                }
                let idx =
                    u32::from_le_bytes([pkl[pos], pkl[pos + 1], pkl[pos + 2], pkl[pos + 3]])
                        as usize;
                pos += 4;
                if let Some(top) = stack.last() {
                    memo.insert(idx, top.clone());
                }
            }
            0x94 => {
                if let Some(top) = stack.last() {
                    let idx = memo.len();
                    memo.insert(idx, top.clone());
                }
            }
            // BINGET / LONG_BINGET
            b'h' => {
                if pos >= pkl.len() {
                    return Err("Truncated BINGET".into());
                }
                let idx = pkl[pos] as usize;
                pos += 1;
                let val = memo.get(&idx).cloned().unwrap_or(PyVal::Opaque);
                stack.push(val);
            }
            b'j' => {
                if pos + 4 > pkl.len() {
                    return Err("Truncated LONG_BINGET".into());
                }
                let idx =
                    u32::from_le_bytes([pkl[pos], pkl[pos + 1], pkl[pos + 2], pkl[pos + 3]])
                        as usize;
                pos += 4;
                let val = memo.get(&idx).cloned().unwrap_or(PyVal::Opaque);
                stack.push(val);
            }
            // BINPERSID
            b'Q' => {
                let pid = stack.pop().ok_or("Stack underflow on BINPERSID")?;
                stack.push(PyVal::PersId(Box::new(pid)));
            }
            // REDUCE
            b'R' => {
                let args = stack.pop().ok_or("Stack underflow on REDUCE args")?;
                let func = stack.pop().ok_or("Stack underflow on REDUCE func")?;
                match func {
                    PyVal::Global(ref g) if g == "collections OrderedDict" => {
                        stack.push(PyVal::Dict(Vec::new()));
                    }
                    PyVal::Global(ref g)
                        if g == "torch._utils _rebuild_tensor_v2"
                            || g == "torch._utils _rebuild_tensor" =>
                    {
                        let arg_list = match args {
                            PyVal::Tuple(v) => v,
                            _ => return Err("Expected tuple args for _rebuild_tensor".into()),
                        };
                        if arg_list.len() < 3 {
                            return Err("Too few args for _rebuild_tensor".into());
                        }
                        let storage_tuple = match &arg_list[0] {
                            PyVal::PersId(inner) => match inner.as_ref() {
                                PyVal::Tuple(t) => t,
                                _ => return Err("Expected tuple inside BINPERSID".into()),
                            },
                            _ => return Err("Expected BINPERSID storage".into()),
                        };
                        if storage_tuple.len() < 5 {
                            return Err("Invalid storage tuple length".into());
                        }
                        let stype = match &storage_tuple[1] {
                            PyVal::Global(s) => s.as_str(),
                            _ => return Err("Invalid storage dtype".into()),
                        };
                        let (dtype, itemsize) = storage_dtype(stype)
                            .ok_or_else(|| format!("Unsupported tensor storage '{stype}'"))?;
                        let data_id = match &storage_tuple[2] {
                            PyVal::Str(s) => s.as_str(),
                            _ => return Err("Invalid storage data_id".into()),
                        };
                        let offset = match arg_list[1] {
                            PyVal::Int(v) if v >= 0 => v as usize,
                            _ => return Err("Invalid tensor storage_offset".into()),
                        };
                        let shape: Vec<usize> = match &arg_list[2] {
                            PyVal::Tuple(dims) => dims
                                .iter()
                                .map(|d| match d {
                                    PyVal::Int(n) if *n >= 0 => Ok(*n as usize),
                                    _ => Err("Invalid tensor shape dim".to_string()),
                                })
                                .collect::<Result<Vec<_>, _>>()?,
                            _ => return Err("Expected shape tuple".into()),
                        };
                        let numel = shape.iter().try_fold(1usize, |acc, &d| acc.checked_mul(d))
                            .ok_or_else(|| "Tensor numel overflow".to_string())?;
                        let byte_start = offset
                            .checked_mul(itemsize)
                            .ok_or_else(|| "Tensor offset overflow".to_string())?;
                        let byte_len = numel
                            .checked_mul(itemsize)
                            .ok_or_else(|| "Tensor byte length overflow".to_string())?;
                        let byte_end = byte_start
                            .checked_add(byte_len)
                            .ok_or_else(|| "Tensor range overflow".to_string())?;

                        let entry_key = format!("{prefix}data/{data_id}");
                        let raw = zip_entries
                            .get(&entry_key)
                            .ok_or_else(|| format!("Missing tensor storage '{entry_key}'"))?;
                        if byte_end > raw.len() {
                            return Err(format!(
                                "Tensor slice {byte_start}..{byte_end} exceeds storage size {}",
                                raw.len()
                            ));
                        }
                        stack.push(PyVal::Tensor(TensorData {
                            dtype,
                            shape,
                            bytes: raw[byte_start..byte_end].to_vec(),
                        }));
                    }
                    _ => stack.push(PyVal::Opaque),
                }
            }
            // SETITEM
            b's' => {
                let val = stack.pop().ok_or("Stack underflow on SETITEM val")?;
                let key = stack.pop().ok_or("Stack underflow on SETITEM key")?;
                if let (Some(PyVal::Dict(entries)), PyVal::Str(k)) = (stack.last_mut(), key) {
                    entries.push((k, val));
                }
            }
            // SETITEMS
            b'u' => {
                let items = pop_mark(&mut stack)?;
                if let Some(PyVal::Dict(entries)) = stack.last_mut() {
                    let mut iter = items.into_iter();
                    while let (Some(k), Some(v)) = (iter.next(), iter.next()) {
                        if let PyVal::Str(ks) = k {
                            entries.push((ks, v));
                        }
                    }
                }
            }
            // APPEND / APPENDS
            b'a' => {
                let val = stack.pop().ok_or("Stack underflow on APPEND")?;
                if let Some(PyVal::List(list)) = stack.last_mut() {
                    list.push(val);
                }
            }
            b'e' => {
                let items = pop_mark(&mut stack)?;
                if let Some(PyVal::List(list)) = stack.last_mut() {
                    list.extend(items);
                }
            }
            // BUILD (e.g. OrderedDict._metadata)
            b'b' => {
                let _state = stack.pop();
            }
            // POP / POP_MARK / DUP
            b'0' => {
                let _ = stack.pop();
            }
            b'1' => {
                let _ = pop_mark(&mut stack)?;
            }
            b'2' => {
                if let Some(top) = stack.last().cloned() {
                    stack.push(top);
                }
            }
            other => {
                return Err(format!(
                    "Unsupported pickle opcode 0x{other:02x} at byte {}",
                    pos - 1
                ));
            }
        }
    }

    let root = stack.pop().ok_or("Empty pickle stack")?;
    let mut out = BTreeMap::new();
    if let PyVal::Dict(entries) = root {
        for (k, v) in entries {
            if let PyVal::Tensor(t) = v {
                out.insert(k, t);
            }
        }
    }
    if out.is_empty() {
        return Err(format!("No tensors found in {}", path.display()));
    }
    Ok(out)
}

fn remap_decoder_key(key: &str, shift_by_one: bool) -> String {
    if key.starts_with("decoder.") {
        return key.to_string();
    }
    if shift_by_one {
        if let Some((head, rest)) = key.split_once('.') {
            if let Ok(idx) = head.parse::<usize>() {
                if idx >= 1 {
                    return format!("decoder.layers.{}.{rest}", idx - 1);
                }
            }
        }
    }
    format!("decoder.layers.{key}")
}

fn remap_encoder_key(key: &str) -> String {
    if key.starts_with("encoder.") {
        return key.to_string();
    }
    format!("encoder.layers.{key}")
}

fn write_safetensors(out_path: &Path, tensors: &BTreeMap<String, TensorData>) -> Result<(), String> {
    if let Some(parent) = out_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create {}: {e}", parent.display()))?;
    }

    let mut header = Map::new();
    let mut offset: usize = 0;
    let mut total_bytes: usize = 0;
    for t in tensors.values() {
        total_bytes += t.bytes.len();
    }
    for (name, t) in tensors {
        let end = offset + t.bytes.len();
        header.insert(
            name.clone(),
            json!({
                "dtype": t.dtype,
                "shape": t.shape,
                "data_offsets": [offset, end],
            }),
        );
        offset = end;
    }

    let header_bytes = serde_json::to_vec(&Value::Object(header))
        .map_err(|e| format!("Failed to serialize safetensors header: {e}"))?;
    let mut out = Vec::with_capacity(8 + header_bytes.len() + total_bytes);
    out.extend_from_slice(&(header_bytes.len() as u64).to_le_bytes());
    out.extend_from_slice(&header_bytes);
    for t in tensors.values() {
        out.extend_from_slice(&t.bytes);
    }

    let seq = TMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let tmp_path = out_path.with_extension(format!("safetensors.{}.{}.tmp", std::process::id(), seq));
    fs::write(&tmp_path, &out)
        .map_err(|e| format!("Failed to write {}: {e}", tmp_path.display()))?;
    fs::rename(&tmp_path, out_path).or_else(|_| {
        let _ = fs::remove_file(out_path);
        fs::rename(&tmp_path, out_path)
    }).map_err(|e| {
        let _ = fs::remove_file(&tmp_path);
        format!("Failed to finalize {}: {e}", out_path.display())
    })
}

pub fn convert_comfy_taesd_to_safetensors(
    decoder_pth: &Path,
    encoder_pth: Option<&Path>,
    out_safetensors: &Path,
) -> Result<usize, String> {
    let dec_tensors = extract_pth_tensors(decoder_pth)?;
    // ComfyUI madebyollin decoder .pth has Clamp() at index 0, so weights start at `1.weight`.
    let shift_by_one =
        dec_tensors.contains_key("1.weight") && !dec_tensors.contains_key("0.weight");

    let mut merged: BTreeMap<String, TensorData> = BTreeMap::new();
    for (k, v) in dec_tensors {
        merged.insert(remap_decoder_key(&k, shift_by_one), v);
    }
    if let Some(enc_path) = encoder_pth {
        if let Ok(enc_tensors) = extract_pth_tensors(enc_path) {
            for (k, v) in enc_tensors {
                merged.insert(remap_encoder_key(&k), v);
            }
        }
    }

    let count = merged.len();
    write_safetensors(out_safetensors, &merged)?;
    Ok(count)
}

fn file_mtime(path: &Path) -> Option<SystemTime> {
    fs::metadata(path).ok()?.modified().ok()
}

/// Scans configured read-only `model_dirs` for ComfyUI split `vae_approx/*_decoder.pth`
/// files and builds/updates compatible diffusers `.safetensors` copies under
/// `<cache_root>/vae_approx/`.
///
/// Returns `(Some(cache_root), log_lines)` when at least one converted file exists.
pub fn sync_comfy_taesd_cache(
    model_dirs: &[String],
    cache_root: &Path,
) -> (Option<PathBuf>, Vec<String>) {
    let out_dir = cache_root.join("vae_approx");
    let mut logs = Vec::new();
    let mut any_available = false;

    for dir in model_dirs {
        let trimmed = dir.trim();
        if trimmed.is_empty() {
            continue;
        }
        let vae_approx_dir = PathBuf::from(trimmed).join("vae_approx");
        let Ok(read_dir) = fs::read_dir(&vae_approx_dir) else {
            continue;
        };
        for entry in read_dir.flatten() {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let Some(file_name) = path.file_name().and_then(|s| s.to_str()) else {
                continue;
            };
            let lower = file_name.to_ascii_lowercase();
            if !lower.ends_with("_decoder.pth") {
                continue;
            }
            let stem = &file_name[..file_name.len() - "_decoder.pth".len()];
            if stem.is_empty() {
                continue;
            }

            let enc_candidate = vae_approx_dir.join(format!("{stem}_encoder.pth"));
            let enc_opt = if enc_candidate.is_file() {
                Some(enc_candidate.as_path())
            } else {
                None
            };

            let out_path = out_dir.join(format!("{stem}.safetensors"));
            let up_to_date = if let (Some(out_m), Some(dec_m)) =
                (file_mtime(&out_path), file_mtime(&path))
            {
                let enc_ok = enc_opt
                    .and_then(file_mtime)
                    .map(|em| out_m >= em)
                    .unwrap_or(true);
                out_m >= dec_m && enc_ok
            } else {
                false
            };

            if up_to_date {
                any_available = true;
                continue;
            }

            match convert_comfy_taesd_to_safetensors(&path, enc_opt, &out_path) {
                Ok(n) => {
                    any_available = true;
                    logs.push(format!(
                        "[taesd] Converted {} -> {} ({n} tensors)",
                        file_name,
                        out_path.display()
                    ));
                }
                Err(e) => {
                    logs.push(format!("[taesd] Skipped {}: {e}", file_name));
                }
            }
        }
    }

    if !any_available {
        if let Ok(rd) = fs::read_dir(&out_dir) {
            any_available = rd
                .flatten()
                .any(|e| e.path().extension().and_then(|s| s.to_str()) == Some("safetensors"));
        }
    }

    if any_available {
        (Some(cache_root.to_path_buf()), logs)
    } else {
        (None, logs)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn build_stored_zip(files: &[(&str, &[u8])]) -> Vec<u8> {
        let mut out = Vec::new();
        let mut cd = Vec::new();
        for (name, content) in files {
            let local_offset = out.len() as u32;
            let name_bytes = name.as_bytes();
            let size = content.len() as u32;
            // Local file header
            out.extend_from_slice(&[0x50, 0x4b, 0x03, 0x04]);
            out.extend_from_slice(&20u16.to_le_bytes());
            out.extend_from_slice(&0u16.to_le_bytes());
            out.extend_from_slice(&0u16.to_le_bytes()); // method = 0
            out.extend_from_slice(&0u16.to_le_bytes());
            out.extend_from_slice(&0u16.to_le_bytes());
            out.extend_from_slice(&0u32.to_le_bytes()); // crc
            out.extend_from_slice(&size.to_le_bytes());
            out.extend_from_slice(&size.to_le_bytes());
            out.extend_from_slice(&(name_bytes.len() as u16).to_le_bytes());
            out.extend_from_slice(&0u16.to_le_bytes());
            out.extend_from_slice(name_bytes);
            out.extend_from_slice(content);

            // Central directory entry
            cd.extend_from_slice(&[0x50, 0x4b, 0x01, 0x02]);
            cd.extend_from_slice(&20u16.to_le_bytes());
            cd.extend_from_slice(&20u16.to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes()); // method = 0
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u32.to_le_bytes());
            cd.extend_from_slice(&size.to_le_bytes());
            cd.extend_from_slice(&size.to_le_bytes());
            cd.extend_from_slice(&(name_bytes.len() as u16).to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u16.to_le_bytes());
            cd.extend_from_slice(&0u32.to_le_bytes());
            cd.extend_from_slice(&local_offset.to_le_bytes());
            cd.extend_from_slice(name_bytes);
        }
        let cd_offset = out.len() as u32;
        let cd_size = cd.len() as u32;
        out.extend_from_slice(&cd);
        // EOCD
        out.extend_from_slice(&[0x50, 0x4b, 0x05, 0x06]);
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(&(files.len() as u16).to_le_bytes());
        out.extend_from_slice(&(files.len() as u16).to_le_bytes());
        out.extend_from_slice(&cd_size.to_le_bytes());
        out.extend_from_slice(&cd_offset.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out
    }

    fn push_binunicode(buf: &mut Vec<u8>, s: &str) {
        buf.push(b'X');
        buf.extend_from_slice(&(s.len() as u32).to_le_bytes());
        buf.extend_from_slice(s.as_bytes());
    }

    fn build_minimal_pth(prefix: &str, key: &str, vals: &[f32]) -> Vec<u8> {
        let mut pkl = Vec::new();
        pkl.extend_from_slice(&[0x80, 2]); // PROTO 2
        pkl.extend_from_slice(b"ccollections\nOrderedDict\n)R(");
        push_binunicode(&mut pkl, key);
        pkl.extend_from_slice(b"ctorch._utils\n_rebuild_tensor_v2\n((");
        push_binunicode(&mut pkl, "storage");
        pkl.extend_from_slice(b"ctorch\nFloatStorage\n");
        push_binunicode(&mut pkl, "0");
        push_binunicode(&mut pkl, "cpu");
        pkl.extend_from_slice(&[b'K', vals.len() as u8]);
        pkl.push(b't');
        pkl.push(b'Q'); // BINPERSID
        pkl.extend_from_slice(&[b'K', 0]); // offset = 0
        pkl.extend_from_slice(&[b'K', vals.len() as u8, 0x85]); // shape (len,)
        pkl.extend_from_slice(&[b'K', 1, 0x85]); // stride (1,)
        pkl.push(0x89); // NEWFALSE
        pkl.extend_from_slice(b"}tR"); // metadata + TUPLE + REDUCE
        pkl.extend_from_slice(b"u."); // SETITEMS + STOP

        let mut raw_bytes = Vec::new();
        for f in vals {
            raw_bytes.extend_from_slice(&f.to_le_bytes());
        }
        let pkl_path = format!("{prefix}/data.pkl");
        let data_path = format!("{prefix}/data/0");
        build_stored_zip(&[(&pkl_path, &pkl), (&data_path, &raw_bytes)])
    }

    #[test]
    fn converts_comfy_decoder_and_encoder_to_safetensors() {
        let tmp = std::env::temp_dir().join(format!(
            "sngtoo_taesd_test_{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&tmp);
        fs::create_dir_all(&tmp).unwrap();

        let dec_path = tmp.join("taesdxl_decoder.pth");
        let enc_path = tmp.join("taesdxl_encoder.pth");
        let out_path = tmp.join("taesdxl.safetensors");

        fs::write(&dec_path, build_minimal_pth("taesdxl_decoder", "1.weight", &[1.5, -2.0]))
            .unwrap();
        fs::write(&enc_path, build_minimal_pth("taesdxl_encoder", "0.weight", &[0.25]))
            .unwrap();

        let n = convert_comfy_taesd_to_safetensors(&dec_path, Some(&enc_path), &out_path).unwrap();
        assert_eq!(n, 2);

        let bytes = fs::read(&out_path).unwrap();
        let hdr_len = u64::from_le_bytes(bytes[0..8].try_into().unwrap()) as usize;
        let hdr: Value = serde_json::from_slice(&bytes[8..8 + hdr_len]).unwrap();
        assert_eq!(hdr["decoder.layers.0.weight"]["dtype"], "F32");
        assert_eq!(hdr["decoder.layers.0.weight"]["shape"], json!([2]));
        assert_eq!(hdr["encoder.layers.0.weight"]["dtype"], "F32");
        assert_eq!(hdr["encoder.layers.0.weight"]["shape"], json!([1]));

        let data_base = 8 + hdr_len;
        let dec_off = hdr["decoder.layers.0.weight"]["data_offsets"][0]
            .as_u64()
            .unwrap() as usize;
        let f0 = f32::from_le_bytes(
            bytes[data_base + dec_off..data_base + dec_off + 4]
                .try_into()
                .unwrap(),
        );
        assert!((f0 - 1.5).abs() < 1e-6);

        let _ = fs::remove_dir_all(&tmp);
    }
}
