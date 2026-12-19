# Setup

## Engine

Download a Windows release from [stable-diffusion.cpp](https://github.com/leejet/stable-diffusion.cpp/releases) and extract `sd-server.exe`, `sd-cli.exe`, and the runtime DLLs into an `engine/` folder next to `sngtoo.exe` (or point **Settings → Engine Folder** to where you extracted them):

```text
Sngtoo/engine/
```

## Optional: Face & Hand Fix detectors

Place the YOLOv8n ONNX weights in `engine/detectors/`:

- `engine/detectors/face_yolov8n.onnx`
- `engine/detectors/hand_yolov8n.onnx`

## Optional: ONNX preprocessors

Place these in `engine/preprocessors/`:

- `engine/preprocessors/rmbg.onnx` — [RMBG-1.4](https://huggingface.co/briaai/RMBG-1.4/blob/main/onnx/model.onnx) for automatic subject selection
- `engine/preprocessors/depth_anything_small.onnx` — [Depth Anything Small](https://huggingface.co/yuvraj108c/Depth-Anything-Onnx/blob/main/depth_anything_vits14.onnx) for ControlNet depth
