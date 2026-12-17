# Sngtoo

Lightweight native desktop studio & local **MCP server** built with **Tauri v2**, **Rust**, and **React** on top of [`stable-diffusion.cpp`](https://github.com/leejet/stable-diffusion.cpp) (`sd-server`).

Designed for fast, zero-bloat local generation with **Anima**, **IllustriousXL / SDXL**, and **Qwen-Image** models — directly reading existing ComfyUI model directories without duplicating weights.

## Features

- **Native Tauri v2 Desktop App** — small binary, instant startup, no Python/Node runtime required at runtime, automatic `sd-server` process management.
- **Smart Model & Component Wiring** — automatically classifies `checkpoints/` (IllustriousXL / SDXL) and `diffusion_models/` (Anima, Qwen-Image) and pairs Anima with `Qwen3-0.6B` + `qwen_image_vae` (with manual override popover).
- **Dedicated Img2Img & Draft Studio** — separate workspace supporting image drafts (drag & drop / `Ctrl+V` clipboard paste), a built-in **Sketch Pad**, an interactive **2D OpenPose Skeleton Editor**, **SDXL ControlNet & Union ProMax** (`openpose`, `scribble`, `canny`, `anime_lineart`, `depth`, `normal`, `tile`, `repaint`) with real-time client-side Canny / Lineart / Scribble preprocessors, plus multi-image **Reference Images** (`anima-edit` / `qwen-image-edit`).
- **Family-Aware LoRA Picker** — searches local LoRAs and filters by active model family with per-LoRA strength sliders.
- **Optional Hires Fix** — native second-pass upscaling via `sd-server` (`4x-AnimeSharp`, `RealESRGAN_x2`, `RealESRGAN_x4`, `Latent`, etc.).
- **Pure-Rust Face Fix & Hand Fix** — YOLOv8 ONNX detection (`tract-onnx`) + padded crop img2img refinement + smooth feathered blending (usable automatically after generation or on demand in **Refine** mode).
- **ONNX Preprocessors** — one-click **Select subject** auto mask (RMBG-1.4) in Inpaint, plus a **Depth (ONNX)** preprocessor (Depth Anything Small) for SDXL ControlNet `depth`.
- **Interactive Inpaint Canvas** — paint/erase masks directly over any generated or uploaded image.
- **Standalone Upscale & Presets** — crisp ESRGAN/AnimeSharp upscaling via `sd-cli` and reusable prompt/parameter presets.
- **Configurable Save Templates** — defaults to `{date}/{seq:5d}_{seed}` (e.g. `2026-12-15/00001_17473910.png`) with recursive gallery scanning and live preview in Settings.
- **Multi-Language UI** — instant switching between **English**, **正體中文 (臺灣)**, and **日本語**.
- **Embedded Local MCP Server + Live AI Agent HUD** — built-in Streamable HTTP MCP endpoint (`http://127.0.0.1:17861/mcp`) hosted directly inside `sngtoo.exe` (only available while the app is open), displaying live AI prompts, previews, and progress inside the app window.

## Setup

### 1. Place `stable-diffusion.cpp` binaries in `engine/`
Download a Windows CUDA 12 (or Vulkan) release from [`leejet/stable-diffusion.cpp/releases`](https://github.com/leejet/stable-diffusion.cpp/releases) and extract `sd-server.exe`, `sd-cli.exe`, and runtime DLLs into:

```text
Sngtoo/engine/
```

### 2. Optional: Face & Hand Fix ONNX Detectors
Place YOLOv8n ONNX detector weights in `engine/detectors/`:

- `engine/detectors/face_yolov8n.onnx`
- `engine/detectors/hand_yolov8n.onnx`

### 3. Optional: ONNX Preprocessors
Place the preprocessor ONNX models in `engine/preprocessors/`:

- `engine/preprocessors/rmbg.onnx` — [RMBG-1.4](https://huggingface.co/briaai/RMBG-1.4/blob/main/onnx/model.onnx) (auto background removal / subject mask)
- `engine/preprocessors/depth_anything_small.onnx` — [Depth Anything Small](https://huggingface.co/yuvraj108c/Depth-Anything-Onnx/blob/main/depth_anything_vits14.onnx) (depth map for ControlNet)

### 4. Build

```bash
npm install
npx tauri build --no-bundle
```

Output:
- Desktop app (with embedded MCP server): `src-tauri/target/release/sngtoo.exe`

For UI development with hot reload:

```bash
npm run tauri dev
```

## Embedded Local MCP Server

Sngtoo hosts a Streamable HTTP MCP server directly inside `sngtoo.exe` at `http://127.0.0.1:17861/mcp` while the app is open:

```json
{
  "mcpServers": {
    "sngtoo": {
      "url": "http://127.0.0.1:17861/mcp"
    }
  }
}
```

Exposed tools:
- `list_models`
- `generate_image`
- `refine_image`
- `list_gallery`
- `get_engine_status`
