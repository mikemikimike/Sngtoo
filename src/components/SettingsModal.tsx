import { useEffect, useMemo, useState } from "react";
import {
  Cpu,
  Download,
  FolderOpen,
  Loader2,
  Plug,
  Plus,
  RefreshCw,
  RotateCw,
  Save,
  Settings,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import {
  LANGUAGES,
  previewFilenameTemplate,
  type LanguageCode,
  type TranslationDict,
} from "../i18n";
import type { AppConfig } from "../types";
import {
  applyUiScale,
  normalizeUiScale,
  UI_SCALE_OPTIONS,
} from "../utils/uiScale";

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

type SettingsTab = "general" | "paths" | "engine" | "system";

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

function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition ${
        checked ? "bg-indigo-500" : "bg-zinc-700"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow transition ${
          checked ? "translate-x-4.5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

/** Splits an i18n flag label like `Flash Attention (--diffusion-fa)` into title + optional CLI flag badge. */
function splitFlagLabel(raw: string): { title: string; flag: string | null } {
  const m = raw.match(/^(.+?)\s*[（(](--[a-z0-9-]+)(?:[，,、]\s*(.+?))?[）)]$/i);
  if (!m) return { title: raw, flag: null };
  const title = m[3] ? `${m[1].trim()} · ${m[3].trim()}` : m[1].trim();
  return { title, flag: m[2] };
}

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
  const [tab, setTab] = useState<SettingsTab>("general");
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

  const needsEngineRestart = useMemo(() => {
    const parsedExtra = extraText
      .split(/\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return (
      draft.engineDir !== config.engineDir ||
      draft.upscalerDir !== config.upscalerDir ||
      (draft.embdDir ?? "") !== (config.embdDir ?? "") ||
      draft.port !== config.port ||
      draft.flashAttn !== config.flashAttn ||
      draft.offloadToCpu !== config.offloadToCpu ||
      draft.vaeOnCpu !== config.vaeOnCpu ||
      draft.clipOnCpu !== config.clipOnCpu ||
      Boolean(draft.vaeTiling) !== Boolean(config.vaeTiling) ||
      JSON.stringify(draft.modelDirs) !== JSON.stringify(config.modelDirs) ||
      JSON.stringify(parsedExtra) !== JSON.stringify(config.extraArgs)
    );
  }, [config, draft, extraText]);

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

  const navItems: {
    id: SettingsTab;
    label: string;
    icon: typeof Settings;
    dot?: boolean;
  }[] = [
    { id: "general", label: t.settingsTabGeneral, icon: SlidersHorizontal },
    { id: "paths", label: t.settingsTabPaths, icon: FolderOpen },
    { id: "engine", label: t.settingsTabEngine, icon: Cpu },
    {
      id: "system",
      label: t.settingsTabSystem,
      icon: Plug,
      dot: updateStatus === "available",
    },
  ];

  const engineToggles = [
    {
      key: "flashAttn",
      label: t.flashAttn,
      checked: draft.flashAttn,
      onChange: (v: boolean) => setDraft({ ...draft, flashAttn: v }),
    },
    {
      key: "offloadToCpu",
      label: t.offloadCpu,
      checked: draft.offloadToCpu,
      onChange: (v: boolean) => setDraft({ ...draft, offloadToCpu: v }),
    },
    {
      key: "vaeOnCpu",
      label: t.vaeCpu,
      checked: draft.vaeOnCpu,
      onChange: (v: boolean) => setDraft({ ...draft, vaeOnCpu: v }),
    },
    {
      key: "clipOnCpu",
      label: t.clipCpu,
      checked: draft.clipOnCpu,
      onChange: (v: boolean) => setDraft({ ...draft, clipOnCpu: v }),
    },
    {
      key: "vaeTiling",
      label: t.vaeTilingSetting,
      checked: Boolean(draft.vaeTiling),
      onChange: (v: boolean) => setDraft({ ...draft, vaeTiling: v }),
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-[580px] max-h-[88vh] w-[780px] max-w-[94vw] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#14161c] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/8 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-indigo-400" />
            <h2 className="text-base font-semibold text-white">
              {t.settingsTitle}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 transition hover:bg-white/5 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Two-column Body */}
        <div className="flex min-h-0 flex-1">
          {/* Left Category Sidebar */}
          <nav className="flex w-[196px] shrink-0 flex-col justify-between border-r border-white/8 bg-[#101218] p-3">
            <div className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition ${
                      active
                        ? "bg-indigo-500/20 text-white ring-1 ring-indigo-400/35"
                        : "text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? "text-indigo-300" : "text-zinc-500"
                      }`}
                    />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.dot && (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="border-t border-white/6 px-2 pt-3 text-xs text-zinc-500">
              Sngtoo{" "}
              <span className="font-mono text-zinc-400">
                v{appVersion || "0.2.0"}
              </span>
            </div>
          </nav>

          {/* Right Content Pane */}
          <div className="flex-1 overflow-y-auto px-6 py-5">
            {error && (
              <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                {error}
              </div>
            )}

            {/* TAB 1: General */}
            {tab === "general" && (
              <div className="space-y-5">
                {/* Appearance */}
                <section className="space-y-4 rounded-xl border border-white/8 bg-[#0e1015] p-4">
                  <h3 className="text-sm font-semibold text-zinc-100">
                    {t.settingsAppearance}
                  </h3>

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
                              setDraft({
                                ...draft,
                                language: lang.code as LanguageCode,
                              })
                            }
                            className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                              active
                                ? "border-indigo-400/60 bg-indigo-500/20 text-white"
                                : "border-white/10 bg-[#14161c] text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                            }`}
                          >
                            {lang.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                      {t.uiScaleLabel}
                    </label>
                    <div className="grid grid-cols-4 gap-2">
                      {UI_SCALE_OPTIONS.map((scale) => {
                        const active =
                          Math.abs((draft.uiScale ?? 1) - scale) < 0.001;
                        return (
                          <button
                            key={scale}
                            type="button"
                            onClick={() =>
                              setDraft({ ...draft, uiScale: scale })
                            }
                            className={`rounded-lg border px-3 py-2 font-medium transition ${
                              active
                                ? "border-indigo-400/60 bg-indigo-500/20 text-white"
                                : "border-white/10 bg-[#14161c] text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                            }`}
                            style={{ fontSize: `${Math.round(12 * scale)}px` }}
                          >
                            {Math.round(scale * 100)}%
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* Output & Naming */}
                <section className="space-y-4 rounded-xl border border-white/8 bg-[#0e1015] p-4">
                  <h3 className="text-sm font-semibold text-zinc-100">
                    {t.settingsOutput}
                  </h3>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                      {t.outputDirLabel}
                    </label>
                    <input
                      value={draft.outputDir}
                      onChange={(e) =>
                        setDraft({ ...draft, outputDir: e.target.value })
                      }
                      className="w-full rounded-lg border border-white/10 bg-[#14161c] px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-zinc-400">
                      {t.filenameTemplateLabel}
                    </label>
                    <input
                      value={draft.filenameTemplate}
                      onChange={(e) =>
                        setDraft({ ...draft, filenameTemplate: e.target.value })
                      }
                      placeholder="{date}/{seq:5d}_{seed}"
                      className="w-full rounded-lg border border-white/10 bg-[#14161c] px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {TEMPLATE_TOKENS.map((tok) => (
                        <button
                          key={tok}
                          type="button"
                          onClick={() => appendToken(tok)}
                          className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-xs text-zinc-300 transition hover:border-indigo-400/40 hover:text-indigo-200"
                        >
                          {tok}
                        </button>
                      ))}
                    </div>
                    <div className="rounded-md border border-white/6 bg-[#14161c] px-3 py-1.5 text-xs text-zinc-400">
                      {t.filenamePreview}:{" "}
                      <span className="font-mono text-indigo-300">
                        {previewFilenameTemplate(draft.filenameTemplate)}
                      </span>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* TAB 2: Models & Paths */}
            {tab === "paths" && (
              <div className="space-y-5">
                <section className="space-y-3 rounded-xl border border-white/8 bg-[#0e1015] p-4">
                  <label className="block text-sm font-semibold text-zinc-100">
                    {t.modelDirsLabel}
                  </label>
                  <div className="space-y-2">
                    {draft.modelDirs.map((dir, i) => (
                      <div
                        key={dir + i}
                        className="flex items-center gap-2 rounded-lg border border-white/8 bg-[#14161c] px-3 py-2 text-xs text-zinc-200"
                      >
                        <span className="flex-1 truncate font-mono">{dir}</span>
                        <button
                          type="button"
                          onClick={() => removeDir(i)}
                          className="rounded p-1 text-zinc-500 transition hover:bg-red-500/10 hover:text-red-400"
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
                        className="flex-1 rounded-lg border border-white/10 bg-[#14161c] px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
                      />
                      <button
                        type="button"
                        onClick={addDir}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:bg-white/10"
                      >
                        <Plus className="h-3.5 w-3.5" /> {t.add}
                      </button>
                    </div>
                  </div>
                </section>

                <section className="space-y-4 rounded-xl border border-white/8 bg-[#0e1015] p-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                      {t.upscalerDirLabel}
                    </label>
                    <input
                      value={draft.upscalerDir}
                      onChange={(e) =>
                        setDraft({ ...draft, upscalerDir: e.target.value })
                      }
                      placeholder="E:\Projects\ComfyUI\models\upscale_models"
                      className="w-full rounded-lg border border-white/10 bg-[#14161c] px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                      {t.embdDirLabel}
                    </label>
                    <input
                      value={draft.embdDir ?? ""}
                      onChange={(e) =>
                        setDraft({ ...draft, embdDir: e.target.value })
                      }
                      placeholder="E:\Projects\ComfyUI\models\embeddings"
                      className="w-full rounded-lg border border-white/10 bg-[#14161c] px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                      {t.engineDirLabel}
                    </label>
                    <input
                      value={draft.engineDir}
                      onChange={(e) =>
                        setDraft({ ...draft, engineDir: e.target.value })
                      }
                      className="w-full rounded-lg border border-white/10 bg-[#14161c] px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
                    />
                  </div>
                </section>
              </div>
            )}

            {/* TAB 3: Engine & Performance */}
            {tab === "engine" && (
              <div className="space-y-5">
                <section className="rounded-xl border border-white/8 bg-[#0e1015]">
                  <div className="border-b border-white/6 px-4 py-3 text-sm font-semibold text-zinc-100">
                    {t.memoryAndSpeed}
                  </div>
                  <div className="divide-y divide-white/6">
                    {engineToggles.map((item) => {
                      const { title, flag } = splitFlagLabel(item.label);
                      return (
                        <div
                          key={item.key}
                          onClick={() => item.onChange(!item.checked)}
                          className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 transition hover:bg-white/[0.02]"
                        >
                          <div className="min-w-0">
                            <div className="text-sm text-zinc-200">{title}</div>
                            {flag && (
                              <span className="mt-0.5 inline-block font-mono text-xs text-zinc-500">
                                {flag}
                              </span>
                            )}
                          </div>
                          <div onClick={(e) => e.stopPropagation()}>
                            <Switch
                              checked={item.checked}
                              onChange={item.onChange}
                              label={title}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="space-y-4 rounded-xl border border-white/8 bg-[#0e1015] p-4">
                  <h3 className="text-sm font-semibold text-zinc-100">
                    {t.settingsAdvancedEngine}
                  </h3>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                        {t.enginePort}
                      </label>
                      <input
                        type="number"
                        value={draft.port}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            port: Number(e.target.value) || 17860,
                          })
                        }
                        className="w-full rounded-lg border border-white/10 bg-[#14161c] px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                        {t.extraCliFlags}
                      </label>
                      <input
                        value={extraText}
                        onChange={(e) => setExtraText(e.target.value)}
                        placeholder="e.g. --weight-residency-ttl 600"
                        className="w-full rounded-lg border border-white/10 bg-[#14161c] px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60"
                      />
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* TAB 4: MCP & Updates */}
            {tab === "system" && (
              <div className="space-y-5">
                {/* MCP */}
                <section className="space-y-4 rounded-xl border border-white/8 bg-[#0e1015] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-zinc-100">
                        {t.mcpServer}
                      </h3>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        {t.mcpToggleHint}
                      </p>
                    </div>
                    <Switch
                      checked={draft.mcpEnabled}
                      onChange={(v) => setDraft({ ...draft, mcpEnabled: v })}
                      label={t.enableMcp}
                    />
                  </div>

                  <div
                    className={`grid grid-cols-3 items-end gap-3 transition ${
                      draft.mcpEnabled ? "opacity-100" : "opacity-45"
                    }`}
                  >
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                        {t.mcpPort}
                      </label>
                      <input
                        type="number"
                        disabled={!draft.mcpEnabled}
                        value={draft.mcpPort}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            mcpPort: Number(e.target.value) || 17861,
                          })
                        }
                        className="w-full rounded-lg border border-white/10 bg-[#14161c] px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-indigo-400/60 disabled:cursor-not-allowed"
                      />
                    </div>
                    <div className="col-span-2 rounded-lg border border-white/6 bg-[#14161c] px-3 py-2 font-mono text-xs text-zinc-400">
                      http://127.0.0.1:{draft.mcpPort}/mcp
                    </div>
                  </div>
                </section>

                {/* App Updates */}
                <section className="space-y-3 rounded-xl border border-white/8 bg-[#0e1015] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-100">
                        {t.appUpdatesTitle}
                      </h3>
                      <div className="mt-0.5 text-xs text-zinc-500">
                        {t.currentVersion}:{" "}
                        <span className="font-mono text-zinc-300">
                          v{appVersion || "0.2.0"}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {updateStatus === "available" && updateInfo && (
                        <button
                          type="button"
                          onClick={onInstallUpdate}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-400"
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
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 disabled:opacity-50"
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
                    <div className="text-xs text-emerald-300">{t.upToDate}</div>
                  )}
                  {updateStatus === "available" && updateInfo && (
                    <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                      <div className="font-medium">
                        {t.updateAvailable}: v{updateInfo.version}
                      </div>
                      {updateInfo.body && (
                        <div className="mt-1.5 max-h-28 overflow-y-auto whitespace-pre-wrap text-zinc-300">
                          {updateInfo.body}
                        </div>
                      )}
                    </div>
                  )}
                  {(updateStatus === "downloading" ||
                    updateStatus === "installing") && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs text-indigo-300">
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
                    <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                      {t.updateCheckFailed}: {updateError}
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-white/8 bg-[#101218]/90 px-5 py-3">
          <span
            className={`truncate text-xs ${
              needsEngineRestart ? "text-amber-300/90" : "text-zinc-500"
            }`}
          >
            {needsEngineRestart ? t.settingsRestartNote : ""}
          </span>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-1.5 text-xs text-zinc-400 transition hover:bg-white/5 hover:text-white"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(false)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                needsEngineRestart
                  ? "border border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10"
                  : "bg-indigo-500 text-white hover:bg-indigo-400"
              }`}
            >
              <Save className="h-3.5 w-3.5" />
              {t.saveOnly}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                needsEngineRestart
                  ? "bg-indigo-500 text-white hover:bg-indigo-400"
                  : "border border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10"
              }`}
            >
              <RotateCw
                className={`h-3.5 w-3.5 ${saving ? "animate-spin" : ""}`}
              />
              {saving ? t.restarting : t.saveAndRestart}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
