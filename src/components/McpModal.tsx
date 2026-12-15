import { useEffect, useState } from "react";
import { Check, Copy, Loader2, Plug, X } from "lucide-react";
import { api } from "../api";
import type { TranslationDict } from "../i18n";
import type { McpInfo } from "../types";

interface Props {
  t: TranslationDict;
  onClose: () => void;
  /** Called after the enabled flag was changed and persisted. */
  onEnabledChange?: (enabled: boolean) => void;
}

export function McpModal({ t, onClose, onEnabledChange }: Props) {
  const [info, setInfo] = useState<McpInfo | null>(null);
  const [copied, setCopied] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);

  useEffect(() => {
    api.getMcpInfo().then(setInfo).catch(() => {});
  }, []);

  const toggleEnabled = async () => {
    if (!info || toggling) return;
    setToggling(true);
    setToggleError(null);
    try {
      const next = await api.setMcpEnabled(!info.enabled);
      setInfo(next);
      onEnabledChange?.(next.enabled);
    } catch (e) {
      setToggleError(String(e));
    } finally {
      setToggling(false);
    }
  };

  const copyConfig = async () => {
    if (!info) return;
    await navigator.clipboard.writeText(info.snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-[520px] max-w-[92vw] rounded-xl border border-white/10 bg-[#15171d] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/8 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Plug className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-white">
              {t.mcpModalTitle}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <p className="text-xs leading-relaxed text-zinc-400">
            {t.mcpModalDesc}
          </p>

          {info && (
            <>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-white/8 bg-[#0e0f12] px-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-zinc-100">
                    {t.mcpServer}
                  </div>
                  <div className="text-xs text-zinc-500">{t.mcpToggleHint}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={info.enabled}
                  aria-label={t.enableMcp}
                  disabled={toggling}
                  onClick={toggleEnabled}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-60 ${
                    info.enabled ? "bg-indigo-500" : "bg-zinc-700"
                  }`}
                >
                  <span
                    className={`inline-flex h-5 w-5 items-center justify-center rounded-full bg-white shadow transition ${
                      info.enabled ? "translate-x-5" : "translate-x-0.5"
                    }`}
                  >
                    {toggling && (
                      <Loader2 className="h-3 w-3 animate-spin text-zinc-500" />
                    )}
                  </span>
                </button>
              </div>

              {(toggleError || (info.enabled && info.error)) && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {toggleError || info.error}
                </div>
              )}

              <div className="flex items-center justify-between rounded-lg border border-white/8 bg-[#0e0f12] px-3 py-2 text-xs">
                <span className="truncate font-mono text-zinc-200">
                  {info.url}
                </span>
                <span
                  className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                    info.running
                      ? "bg-emerald-500/15 text-emerald-300"
                      : info.enabled
                      ? "bg-red-500/15 text-red-300"
                      : "bg-zinc-500/20 text-zinc-400"
                  }`}
                >
                  {info.running
                    ? t.listening
                    : info.enabled
                    ? t.mcpStopped
                    : t.disabled}
                </span>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-sm font-medium text-zinc-400">
                    {t.mcpConfigSnippet}
                  </span>
                  <button
                    onClick={copyConfig}
                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-sm text-indigo-300 hover:bg-white/5"
                  >
                    {copied ? (
                      <Check className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copied ? t.copied : t.copyJson}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-lg border border-white/8 bg-[#0b0c0f] p-3 font-mono text-sm leading-relaxed text-zinc-200">
                  {info.snippet}
                </pre>
              </div>

              <div>
                <div className="mb-1.5 text-sm font-medium text-zinc-400">
                  {t.exposedTools}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {info.tools.map((tool) => (
                    <span
                      key={tool}
                      className="rounded-md border border-white/8 bg-white/5 px-2 py-0.5 font-mono text-sm text-zinc-200"
                    >
                      {tool}
                    </span>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
