import { useEffect, useRef, useState } from "react";
import { RefreshCw, Copy, Check, X } from "lucide-react";
import { api } from "../api";

interface Props {
  onClose: () => void;
}

export function LogsDrawer({ onClose }: Props) {
  const [logs, setLogs] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const fetchLogs = async () => {
    try {
      const lines = await api.getLogs();
      setLogs(lines);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchLogs();
    const id = setInterval(fetchLogs, 1500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs.length]);

  const copyLogs = async () => {
    await navigator.clipboard.writeText(logs.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-[52vh] w-full max-w-5xl flex-col rounded-t-xl border border-b-0 border-white/10 bg-[#12141a] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/8 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-zinc-200">
              sd-server.exe Logs
            </span>
            <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
              {logs.length} lines
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={fetchLogs}
              className="rounded p-1 text-zinc-400 hover:bg-white/5 hover:text-white"
              title="Refresh"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={copyLogs}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-zinc-300 hover:bg-white/5"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? "Copied" : "Copy"}
            </button>
            <button
              onClick={onClose}
              className="rounded p-1 text-zinc-400 hover:bg-white/5 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
          {logs.length === 0 ? (
            <div className="text-zinc-500">No log output yet.</div>
          ) : (
            logs.map((line, i) => (
              <div
                key={i}
                className={
                  line.includes("ERROR") || line.includes("error")
                    ? "text-red-400"
                    : line.includes("WARN")
                    ? "text-amber-300"
                    : "text-zinc-300"
                }
              >
                {line}
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>
      </div>
    </div>
  );
}
