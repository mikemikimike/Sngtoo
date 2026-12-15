import { useEffect, useState } from "react";
import { Check, Copy, Plug, X } from "lucide-react";
import { api } from "../api";
import type { McpInfo } from "../types";

interface Props {
  onClose: () => void;
}

export function McpModal({ onClose }: Props) {
  const [info, setInfo] = useState<McpInfo | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api.getMcpInfo().then(setInfo).catch(() => {});
  }, []);

  const copyConfig = async () => {
    if (!info) return;
    await navigator.clipboard.writeText(info.claudeSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-[540px] max-w-[92vw] rounded-xl border border-white/10 bg-[#15171d] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/8 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Plug className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-white">Local MCP Server</h2>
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
            Connect AI agents (Claude Code, T3 Code, Codex, Cursor) directly to
            Sngtoo via stdio MCP. If Sngtoo is open, MCP reuses the live CUDA
            engine; otherwise it spawns <code className="text-zinc-200">sd-server.exe</code>{" "}
            on demand and saves images straight into your Sngtoo gallery.
          </p>

          {info && (
            <>
              <div className="flex items-center justify-between rounded-lg border border-white/8 bg-[#0e0f12] px-3 py-2 text-xs">
                <span className="truncate font-mono text-zinc-300">
                  {info.binaryPath}
                </span>
                <span
                  className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    info.binaryExists
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-amber-500/15 text-amber-300"
                  }`}
                >
                  {info.binaryExists ? "Ready" : "Not Built"}
                </span>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-400">
                    MCP Config Snippet
                  </span>
                  <button
                    onClick={copyConfig}
                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-indigo-300 hover:bg-white/5"
                  >
                    {copied ? (
                      <Check className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copied ? "Copied" : "Copy JSON"}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-lg border border-white/8 bg-[#0b0c0f] p-3 font-mono text-[11px] leading-relaxed text-zinc-200">
                  {info.claudeSnippet}
                </pre>
              </div>

              <div>
                <div className="mb-1.5 text-[11px] font-medium text-zinc-400">
                  Exposed Tools
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {info.tools.map((t) => (
                    <span
                      key={t}
                      className="rounded-md border border-white/8 bg-white/5 px-2 py-0.5 font-mono text-[11px] text-zinc-200"
                    >
                      {t}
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
