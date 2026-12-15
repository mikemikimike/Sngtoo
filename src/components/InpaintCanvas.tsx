import { useEffect, useRef, useState } from "react";
import { Eraser, Paintbrush, RotateCcw, Upload } from "lucide-react";
import type { TranslationDict } from "../i18n";

interface Props {
  t: TranslationDict;
  imageSrc: string | null;
  onUploadImage: (dataUrl: string, width: number, height: number) => void;
  onMaskChange: (maskDataUrl: string | null) => void;
}

export function InpaintCanvas({
  t,
  imageSrc,
  onUploadImage,
  onMaskChange,
}: Props) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [tool, setTool] = useState<"brush" | "eraser">("brush");
  const [brushSize, setBrushSize] = useState(42);
  const [drawing, setDrawing] = useState(false);
  const [hasStrokes, setHasStrokes] = useState(false);
  const [naturalSize, setNaturalSize] = useState({ w: 0, h: 0 });
  const lastPos = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setHasStrokes(false);
    onMaskChange(null);
  }, [imageSrc]);

  const emitMask = () => {
    const canvas = maskCanvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return;

    // Export clean B&W mask (black = keep, white = inpaint)
    const out = document.createElement("canvas");
    out.width = canvas.width;
    out.height = canvas.height;
    const ctx = out.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, out.width, out.height);

    const srcCtx = canvas.getContext("2d");
    if (!srcCtx) return;
    const srcData = srcCtx.getImageData(0, 0, canvas.width, canvas.height);
    const dstData = ctx.getImageData(0, 0, out.width, out.height);
    let painted = false;
    for (let i = 0; i < srcData.data.length; i += 4) {
      if (srcData.data[i + 3] > 20) {
        dstData.data[i] = 255;
        dstData.data[i + 1] = 255;
        dstData.data[i + 2] = 255;
        dstData.data[i + 3] = 255;
        painted = true;
      }
    }
    ctx.putImageData(dstData, 0, 0);
    setHasStrokes(painted);
    onMaskChange(painted ? out.toDataURL("image/png") : null);
  };

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = maskCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const strokeAt = (x: number, y: number, from?: { x: number; y: number } | null) => {
    const canvas = maskCanvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = brushSize;
    if (tool === "brush") {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = "rgba(239, 68, 68, 0.72)";
      ctx.fillStyle = "rgba(239, 68, 68, 0.72)";
    } else {
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "rgba(0,0,0,1)";
      ctx.fillStyle = "rgba(0,0,0,1)";
    }
    if (from) {
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(x, y);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, brushSize / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  const clearMask = () => {
    const canvas = maskCanvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasStrokes(false);
    onMaskChange(null);
  };

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      const dataUrl = reader.result;
      const tmp = new Image();
      tmp.onload = () => {
        onUploadImage(dataUrl, tmp.naturalWidth, tmp.naturalHeight);
      };
      tmp.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  if (!imageSrc) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-6">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
          }}
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex w-96 flex-col items-center gap-2 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-8 py-12 text-center transition hover:border-indigo-400/50 hover:bg-indigo-500/5"
        >
          <Upload className="h-7 w-7 text-indigo-400" />
          <div className="text-sm font-medium text-zinc-200">
            {t.loadInpaintTitle}
          </div>
          <div className="text-xs text-zinc-500">
            {t.loadInpaintDesc}
          </div>
        </button>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Compact Mask Toolbar */}
      <div className="flex items-center justify-between border-b border-white/8 bg-[#12141a]/90 px-4 py-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setTool("brush")}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              tool === "brush"
                ? "bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/40"
                : "text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
            }`}
          >
            <Paintbrush className="h-3.5 w-3.5" /> {t.paintMask}
          </button>
          <button
            onClick={() => setTool("eraser")}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              tool === "eraser"
                ? "bg-white/15 text-white ring-1 ring-white/25"
                : "text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
            }`}
          >
            <Eraser className="h-3.5 w-3.5" /> {t.erase}
          </button>
          <div className="mx-1 h-4 w-px bg-white/10" />
          <span className="text-[11px] text-zinc-400">{t.brush}</span>
          <input
            type="range"
            min={8}
            max={160}
            value={brushSize}
            onChange={(e) => setBrushSize(Number(e.target.value))}
            className="h-1 w-28 cursor-pointer"
          />
          <span className="w-8 font-mono text-[11px] text-zinc-300">
            {brushSize}px
          </span>
        </div>

        <div className="flex items-center gap-2">
          {naturalSize.w > 0 && (
            <span className="font-mono text-[11px] text-zinc-500">
              {naturalSize.w}×{naturalSize.h}
            </span>
          )}
          <button
            onClick={clearMask}
            disabled={!hasStrokes}
            className="inline-flex items-center gap-1 rounded-md border border-white/10 px-2.5 py-1 text-xs text-zinc-300 hover:bg-white/5 disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" /> {t.clearMask}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-md border border-white/10 px-2.5 py-1 text-xs text-zinc-300 hover:bg-white/5"
          >
            <Upload className="h-3.5 w-3.5" /> {t.replace}
          </button>
        </div>
      </div>

      {/* Paintable Canvas */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-5">
        <div className="relative flex max-h-full max-w-full items-center justify-center">
          <img
            ref={imgRef}
            src={imageSrc}
            alt="Inpaint base"
            draggable={false}
            onLoad={(e) => {
              const im = e.currentTarget;
              setNaturalSize({ w: im.naturalWidth, h: im.naturalHeight });
              const c = maskCanvasRef.current;
              if (c) {
                c.width = im.naturalWidth;
                c.height = im.naturalHeight;
              }
            }}
            className="max-h-[calc(100vh-240px)] max-w-full select-none rounded-lg border border-white/10 object-contain shadow-2xl"
          />
          <canvas
            ref={maskCanvasRef}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrawing(true);
              const pt = getCoords(e);
              lastPos.current = pt;
              strokeAt(pt.x, pt.y, null);
            }}
            onPointerMove={(e) => {
              if (!drawing) return;
              const pt = getCoords(e);
              strokeAt(pt.x, pt.y, lastPos.current);
              lastPos.current = pt;
            }}
            onPointerUp={() => {
              if (!drawing) return;
              setDrawing(false);
              lastPos.current = null;
              emitMask();
            }}
            className="absolute inset-0 h-full w-full cursor-crosshair rounded-lg"
          />
        </div>
      </div>
    </div>
  );
}
