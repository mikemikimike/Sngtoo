import { useEffect, useState } from "react";
import { Download, Loader2, Plus, RefreshCw, RotateCw, Save, Trash2, X } from "lucide-react";
import {
  LANGUAGES,
  previewFilenameTemplate,
  type LanguageCode,
  type TranslationDict,
} from "../i18n";
import type { AppConfig } from "../types";
import { applyUiScale, normalizeUiScale, UI_SCALE_OPTIONS } from "../utils/uiScale";

export interface UpdateSummary {
  version: string;
  body?: string | null;
}

export type UpdateStatus =
  | "idle"
  | "checking"
  | "up_to_date"
  | "available"
  | "downloading"
  | "installing"
  | "error";

interface Props {
  config: AppConfig;
  t: TranslationDict;
  appVersion: string;
  updateStatus: UpdateStatus;
  updateInfo: UpdateSummary | null;
  updateProgress: number | null;
  updateError: string | null;
  onCheckUpdate: () => Promise<void>;
  onInstallUpdate: () => Promise<void>;
  onClose: () => void;
  onSave: (config: AppConfig, restart: boolean) => Promise<void>;
}

const TEMPLATE_TOKENS = [
  "{date}",
  "{seq:5d}",
  "{seed}",
  "{model}",
  "{time}",
  "{year}",
  "{month}",
  "{day}",
];

export function SettingsModal({
  config,
  t,
  appVersion,
  updateStatus,
  updateInfo,
  updateProgress,
  updateError,
  onCheckUpdate,
  onInstallUpdate,
  onClose,
  onSave,
}: Props) {
  const [draft, setDraft] = useState<AppConfig>({
    ...config,
    modelDirs: [...config.modelDirs],
    extraArgs: [...config.extraArgs],
    filenameTemplate: config.filenameTemplate || "{date}/{seq:5d}_{seed}",
    language: config.language || "en",
    uiScale: normalizeUiScale(config.uiScale),
  });
  const [newDir, setNewDir] = useState("");
  const [extraText, setExtraText] = useState(config.extraArgs.join(" "));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Live-preview the text size while the modal is open; App re-applies the
  // saved value when the modal closes.
  useEffect(() => {
    applyUiScale(draft.uiScale);
  }, [draft.uiScale]);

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

  const appendToken = (tok: string) => {
    setDraft((prev) => ({
      ...prev,
      filenameTemplate: prev.filenameTemplate
        ? `${prev.filenameTemplate}_${tok}`
        : tok,
    }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-[640px] max-w-[92vw] rounded-xl border border-white/10 bg-[#15171d] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/8 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-white">{t.settingsTitle}</h2>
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

          {/* Language */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">
              {t.languageLabel}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {LANGUAGES.map((lang) => {
                const active = draft.language === lang.code;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() =>
                      setDraft({ ...draft, language: lang.code as LanguageCode })
                    }
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? "border-indigo-400/60 bg-indigo-500/20 text-white"
                        : "border-white/10 bg-[#0e0f12] text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                    }`}
                  >
                    {lang.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* UI text size */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">
              {t.uiScaleLabel}
            </label>
            <div className="grid grid-cols-4 gap-2">
              {UI_SCALE_OPTIONS.map((scale) => {
                const active = Math.abs((draft.uiScale ?? 1) - scale) < 0.001;
                return (
                  <button
                    key={scale}
                    type="button"
                    onClick={() => setDraft({ ...draft, uiScale: scale })}
                    className={`rounded-lg border px-3 py-1.5 font-medium transition ${
                      active
                        ? "border-indigo-400/60 bg-indigo-500/20 text-white"
                        : "border-white/10 bg-[#0e0f12] text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                    }`}
                    style={{ fontSize: `${Math.round(12 * scale)}px` }}
                  >
                    {Math.round(scale * 100)}%
                  </button>
                );
              })}
            </div>
          </div>

          {/* Save Path & Filename Template */}
          <div className="rounded-lg border border-white/8 bg-[#0e0f12] p-3 space-y-2">
            <label className="block text-xs font-medium text-zinc-300">
              {t.filenameTemplateLabel}
            </label>
            <input
              value={draft.filenameTemplate}
              onChange={(e) =>
                setDraft({ ...draft, filenameTemplate: e.target.value })
              }
              placeholder="{date}/{seq:5d}_{seed}"
              className="w-full rounded-md border border-white/10 bg-[#15171d] px-3 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
            />
            <div className="flex flex-wrap gap-1">
              {TEMPLATE_TOKENS.map((tok) => (
                <button
                  key={tok}
                  type="button"
                  onClick={() => appendToken(tok)}
                  className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-xs text-zinc-300 hover:border-indigo-400/40 hover:text-indigo-200"
                >
                  {tok}
                </button>
              ))}
            </div>
            <div className="text-sm text-zinc-400">
              {t.filenamePreview}:{" "}
              <span className="font-mono text-indigo-300">
                {previewFilenameTemplate(draft.filenameTemplate)}
              </span>
            </div>
          </div>

          {/* Model Dirs */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">
              {t.modelDirsLabel}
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
                  <Plus className="h-3.5 w-3.5" /> {t.add}
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              {t.upscalerDirLabel}
            </label>
            <input
              value={draft.upscalerDir}
              onChange={(e) =>
                setDraft({ ...draft, upscalerDir: e.target.value })
              }
              placeholder="E:\Projects\ComfyUI\models\upscale_models"
              className="w-full rounded-lg border border-white/10 bg-[#0e0f12] px-3 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              {t.embdDirLabel}
            </label>
            <input
              value={draft.embdDir ?? ""}
              onChange={(e) =>
                setDraft({ ...draft, embdDir: e.target.value })
              }
              placeholder="E:\Projects\ComfyUI\models\embeddings"
              className="w-full rounded-lg border border-white/10 bg-[#0e0f12] px-3 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                {t.engineDirLabel}
              </label>
              <input
                value={draft.engineDir}
                onChange={(e) =>
                  setDraft({ ...draft, engineDir: e.target.value })
                }
                className="w-full rounded-lg border border-white/10 bg-[#0e0f12] px-3 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                {t.outputDirLabel}
              </label>
              <input
                value={draft.outputDir}
                onChange={(e) =>
                  setDraft({ ...draft, outputDir: e.target.value })
                }
                className="w-full rounded-lg border border-white/10 bg-[#0e0f12] px-3 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                {t.enginePort}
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
                {t.mcpPort}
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
                {t.enableMcp}
              </label>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              {t.extraCliFlags}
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
              {t.memoryAndSpeed}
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
                {t.flashAttn}
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.offloadToCpu}
                  onChange={(e) =>
                    setDraft({ ...draft, offloadToCpu: e.target.checked })
                  }
                />
                {t.offloadCpu}
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.vaeOnCpu}
                  onChange={(e) =>
                    setDraft({ ...draft, vaeOnCpu: e.target.checked })
                  }
                />
                {t.vaeCpu}
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.clipOnCpu}
                  onChange={(e) =>
                    setDraft({ ...draft, clipOnCpu: e.target.checked })
                  }
                />
                {t.clipCpu}
              </label>
              <label className="col-span-2 flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(draft.vaeTiling)}
                  onChange={(e) =>
                    setDraft({ ...draft, vaeTiling: e.target.checked })
                  }
                />
                {t.vaeTilingSetting}
              </label>
            </div>
          </div>

          {/* App Updates */}
          <div className="rounded-lg border border-white/8 bg-[#0e0f12] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-zinc-200">
                  {t.appUpdatesTitle}
                </div>
                <div className="text-sm text-zinc-500">
                  {t.currentVersion}:{" "}
                  <span className="font-mono text-zinc-300">
                    v{appVersion || "0.2.0"}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {updateStatus === "available" && updateInfo && (
                  <button
                    type="button"
                    onClick={onInstallUpdate}
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-400"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {t.installAndRestart}
                  </button>
                )}
                <button
                  type="button"
                  disabled={
                    updateStatus === "checking" ||
                    updateStatus === "downloading" ||
                    updateStatus === "installing"
                  }
                  onClick={onCheckUpdate}
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 disabled:opacity-50"
                >
                  {updateStatus === "checking" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  {updateStatus === "checking"
                    ? t.checkingUpdates
                    : t.checkForUpdates}
                </button>
              </div>
            </div>

            {updateStatus === "up_to_date" && (
              <div className="text-sm text-emerald-300">{t.upToDate}</div>
            )}
            {updateStatus === "available" && updateInfo && (
              <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-2 text-sm text-emerald-200">
                <div className="font-medium">
                  {t.updateAvailable}: v{updateInfo.version}
                </div>
                {updateInfo.body && (
                  <div className="mt-1 max-h-24 overflow-y-auto whitespace-pre-wrap text-xs text-zinc-300">
                    {updateInfo.body}
                  </div>
                )}
              </div>
            )}
            {(updateStatus === "downloading" || updateStatus === "installing") && (
              <div className="space-y-1">
                <div className="flex justify-between text-sm text-indigo-300">
                  <span>
                    {updateStatus === "installing"
                      ? t.installingUpdate
                      : t.downloadingUpdate}
                  </span>
                  {updateProgress !== null && (
                    <span className="font-mono">{updateProgress}%</span>
                  )}
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-indigo-400 transition-all"
                    style={{
                      width: `${
                        updateStatus === "installing"
                          ? 100
                          : updateProgress ?? 20
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}
            {updateStatus === "error" && updateError && (
              <div className="rounded-md border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-sm text-red-300">
                {t.updateCheckFailed}: {updateError}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-white/8 px-5 py-3">
          <button
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-xs text-zinc-400 hover:bg-white/5 hover:text-white"
          >
            {t.cancel}
          </button>
          <button
            disabled={saving}
            onClick={() => handleSave(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:bg-white/10 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {t.saveOnly}
          </button>
          <button
            disabled={saving}
            onClick={() => handleSave(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-50"
          >
            <RotateCw className={`h-3.5 w-3.5 ${saving ? "animate-spin" : ""}`} />
            {saving ? t.restarting : t.saveAndRestart}
          </button>
        </div>
      </div>
    </div>
  );
}
