<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="112" alt="Sngtoo icon">
</p>

<h1 align="center">Sngtoo</h1>

<p align="center">
  A lightweight desktop app for local AI image generation, built with Tauri, Rust, and React on top of <a href="https://github.com/leejet/stable-diffusion.cpp">stable-diffusion.cpp</a>.
</p>

> **Beta:** Sngtoo is still in beta and has only been tested on NVIDIA GPUs (Windows, CUDA 12).

## Features

- **Local image generation** — supports Anima, IllustriousXL / SDXL, and Qwen-Image models, and reads your existing ComfyUI model folders without duplicating weights.
- **Img2Img & drafting** — sketch pad, OpenPose editor, ControlNet, reference images, and inpainting with an interactive mask canvas.
- **LoRAs, Hires Fix & upscaling** — pick local LoRAs by model family, run an optional second-pass upscale, or upscale images on their own.
- **Face & Hand Fix** — automatic or on-demand detection and img2img refinement.
- **Gallery & presets** — configurable save templates and reusable prompt/parameter presets.
- **Multi-language UI** — English, 正體中文 (臺灣), and 日本語.
- **Built-in MCP server** — lets local AI agents generate and refine images while the app is open, with live progress shown in the app.

## Setup

### 1. Add the engine

Download a Windows release from [stable-diffusion.cpp](https://github.com/leejet/stable-diffusion.cpp/releases) and extract `sd-server.exe`, `sd-cli.exe`, and the runtime DLLs into:

```text
Sngtoo/engine/
```

### 2. Optional: Face & Hand Fix detectors

Place the YOLOv8n ONNX weights in `engine/detectors/`:

- `engine/detectors/face_yolov8n.onnx`
- `engine/detectors/hand_yolov8n.onnx`

### 3. Optional: ONNX preprocessors

Place these in `engine/preprocessors/`:

- `engine/preprocessors/rmbg.onnx` — [RMBG-1.4](https://huggingface.co/briaai/RMBG-1.4/blob/main/onnx/model.onnx) for automatic subject selection
- `engine/preprocessors/depth_anything_small.onnx` — [Depth Anything Small](https://huggingface.co/yuvraj108c/Depth-Anything-Onnx/blob/main/depth_anything_vits14.onnx) for ControlNet depth

### 4. Build

```bash
npm install
npx tauri build --no-bundle
```

The output is `src-tauri/target/release/sngtoo.exe`.

For UI development with hot reload:

```bash
npm run tauri dev
```

## MCP server

While the app is open, it serves a local MCP endpoint at `http://127.0.0.1:17861/mcp`:

```json
{
  "mcpServers": {
    "sngtoo": {
      "url": "http://127.0.0.1:17861/mcp"
    }
  }
}
```

Available tools:

- `list_models`
- `generate_image`
- `refine_image`
- `list_gallery`
- `get_engine_status`
