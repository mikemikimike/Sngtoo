import { useState } from "react";
import { Plus, Trash2, X, RotateCw } from "lucide-react";
import type { AppConfig } from "../types";

interface Props {
  config: AppConfig;
  onClose: () => void;
  onSave: (config: AppConfig, restart: boolean) => Promise<void>;
}

export function SettingsModal({ config, onClose, onSave }: Props) {
  const [draft, setDraft] = useState<AppConfig>({
    ...config,
    modelDirs: [...config.modelDirs],
    extraArgs: [...config.extraArgs],
  });
  const [newDir, setNewDir] = useState("");
  const [extraText, setExtraText] = useState(config.extraArgs.join(" "));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addDir = () => {
    const trimmed = newDir.trim();
    if (!trimmed) return;
    if (!draft.modelDirs.includes(trimmed)) {
      setDraft({ ...draft, modelDirs: [...draft.modelDirs, trimmed] });
    }
    setNewDir("");
  };

  const removeDir = (idx: number) => {
    setDraft({
      ...draft,
      modelDirs: draft.modelDirs.filter((_, i) => i !== idx),
    });
  };

  const handleSave = async (restart: boolean) => {
    setSaving(true);
    setError(null);
    try {
      const parsedExtra = extraText
        .split(/\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      await onSave({ ...draft, extraArgs: parsedExtra }, restart);
      onClose();
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-[580px] max-w-[92vw] rounded-xl border border-white/10 bg-[#15171d] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/8 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-white">Engine & Paths</h2>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[72vh] space-y-4 overflow-y-auto px-5 py-4">
          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">
              Model Directories (read-only ComfyUI layout supported)
            </label>
            <div className="space-y-1.5">
              {draft.modelDirs.map((dir, i) => (
                <div
                  key={dir + i}
                  className="flex items-center gap-2 rounded-lg border border-white/8 bg-[#0e0f12] px-3 py-1.5 text-xs text-zinc-200"
                >
                  <span className="flex-1 truncate font-mono">{dir}</span>
                  <button
                    onClick={() => removeDir(i)}
                    className="text-zinc-500 hover:text-red-400"
                    title="Remove"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <div className="flex gap-2">
                <input
                  value={newDir}
                  onChange={(e) => setNewDir(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addDir()}
                  placeholder="E:\Path\To\models"
                  className="flex-1 rounded-lg border border-white/10 bg-[#0e0f12] px-3 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
                />
                <button
                  onClick={addDir}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Upscaler Models Folder (`4x-AnimeSharp.pth`, `RealESRGAN_x2.pth`, ...)
            </label>
            <input
              value={draft.upscalerDir}
              onChange={(e) => setDraft({ ...draft, upscalerDir: e.target.value })}
              placeholder="E:\Projects\ComfyUI\models\upscale_models"
              className="w-full rounded-lg border border-white/10 bg-[#0e0f12] px-3 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Engine Folder (`sd-server.exe`)
              </label>
              <input
                value={draft.engineDir}
                onChange={(e) => setDraft({ ...draft, engineDir: e.target.value })}
                className="w-full rounded-lg border border-white/10 bg-[#0e0f12] px-3 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Output Folder
              </label>
              <input
                value={draft.outputDir}
                onChange={(e) => setDraft({ ...draft, outputDir: e.target.value })}
                className="w-full rounded-lg border border-white/10 bg-[#0e0f12] px-3 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Engine Port
              </label>
              <input
                type="number"
                value={draft.port}
                onChange={(e) =>
                  setDraft({ ...draft, port: Number(e.target.value) || 17860 })
                }
                className="w-full rounded-lg border border-white/10 bg-[#0e0f12] px-3 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                MCP HTTP Port
              </label>
              <input
                type="number"
                value={draft.mcpPort}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    mcpPort: Number(e.target.value) || 17861,
                  })
                }
                className="w-full rounded-lg border border-white/10 bg-[#0e0f12] px-3 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
              />
            </div>
            <div className="flex items-end pb-1.5">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                <input
                  type="checkbox"
                  checked={draft.mcpEnabled}
                  onChange={(e) =>
                    setDraft({ ...draft, mcpEnabled: e.target.checked })
                  }
                />
                Enable MCP
              </label>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Extra CLI Flags
            </label>
            <input
              value={extraText}
              onChange={(e) => setExtraText(e.target.value)}
              placeholder="e.g. --vae-tiling --weight-residency-ttl 600"
              className="w-full rounded-lg border border-white/10 bg-[#0e0f12] px-3 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
            />
          </div>

          <div className="rounded-lg border border-white/8 bg-[#0e0f12] p-3">
            <div className="mb-2 text-xs font-medium text-zinc-300">
              Memory & Speed
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs text-zinc-300">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.flashAttn}
                  onChange={(e) =>
                    setDraft({ ...draft, flashAttn: e.target.checked })
                  }
                />
                Flash Attention (`--diffusion-fa`)
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.offloadToCpu}
                  onChange={(e) =>
                    setDraft({ ...draft, offloadToCpu: e.target.checked })
                  }
                />
                Offload to CPU (`--offload-to-cpu`)
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.vaeOnCpu}
                  onChange={(e) =>
                    setDraft({ ...draft, vaeOnCpu: e.target.checked })
                  }
                />
                VAE on CPU (`--vae-on-cpu`)
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.clipOnCpu}
                  onChange={(e) =>
                    setDraft({ ...draft, clipOnCpu: e.target.checked })
                  }
                />
                Text Encoder on CPU (`--clip-on-cpu`)
              </label>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-white/8 px-5 py-3">
          <button
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-xs text-zinc-400 hover:bg-white/5 hover:text-white"
          >
            Cancel
          </button>
          <button
            disabled={saving}
            onClick={() => handleSave(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-50"
          >
            <RotateCw className={`h-3.5 w-3.5 ${saving ? "animate-spin" : ""}`} />
            {saving ? "Restarting..." : "Save & Restart Engine"}
          </button>
        </div>
      </div>
    </div>
  );
}
