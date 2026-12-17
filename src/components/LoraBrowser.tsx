import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ExternalLink,
  Grid2x2,
  List,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Search,
  Star,
  X,
} from "lucide-react";
import { api } from "../api";
import type { TranslationDict } from "../i18n";
import type { CivitaiInfo, LoraIndexEntry, LoraSelection } from "../types";
import {
  civitaiImageUrl,
  fetchCivitaiInfo,
  getCachedCivitai,
} from "../utils/civitai";
import { LoraWeightInput } from "./LoraWeightInput";

interface Props {
  t: TranslationDict;
  entries: LoraIndexEntry[];
  loading: boolean;
  error: string | null;
  scannedAt?: string;
  currentFamily?: string;
  currentModelLabel?: string;
  civitaiEnabled?: boolean;
  selectedLoras: LoraSelection[];
  onToggle: (path: string) => void;
  onWeightChange: (path: string, value: number) => void;
  onRemove: (path: string) => void;
  onInsertTrigger: (trigger: string) => void;
  onFavoriteChange: (path: string, favorite: boolean) => void;
  onRefresh: () => void;
  onClose: () => void;
}

const GRADIENTS = [
  "linear-gradient(140deg,#4c1d95,#7c3aed 45%,#f472b6)",
  "linear-gradient(140deg,#831843,#f472b6 55%,#fde68a)",
  "linear-gradient(140deg,#1e293b,#64748b 60%,#e2e8f0)",
  "linear-gradient(140deg,#0f172a,#0ea5e9 50%,#e879f9)",
  "linear-gradient(140deg,#111827,#4b5563 55%,#d1d5db)",
  "linear-gradient(140deg,#1c1917,#b45309 55%,#fde68a)",
  "linear-gradient(140deg,#312e81,#a78bfa 50%,#fbcfe8)",
  "linear-gradient(140deg,#0369a1,#38bdf8 50%,#fef3c7)",
  "linear-gradient(140deg,#0c0a09,#dc2626 55%,#fbbf24)",
  "linear-gradient(140deg,#be185d,#fb7185 50%,#fde68a)",
  "linear-gradient(140deg,#292524,#78716c 55%,#f5f5f4)",
  "linear-gradient(140deg,#064e3b,#34d399 50%,#a7f3d0)",
];

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function gradientFor(name: string): string {
  return GRADIENTS[hashString(name) % GRADIENTS.length];
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "—";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
}

function baseLabel(base: string, t: TranslationDict): string {
  switch (base) {
    case "anima":
      return "Anima";
    case "illustrious":
      return "IllustriousXL";
    case "sdxl":
      return "SDXL";
    case "sd1":
      return "SD 1.5";
    default:
      return t.loraBaseUnknown;
  }
}

function baseTagClass(base: string): string {
  switch (base) {
    case "anima":
      return "text-emerald-300";
    case "illustrious":
      return "text-fuchsia-300";
    case "sdxl":
      return "text-sky-300";
    case "sd1":
      return "text-amber-300";
    default:
      return "text-zinc-300";
  }
}

type Compat = "ok" | "bad" | "none";

function compatStatus(base: string, family?: string): Compat {
  if (!family) return "none";
  if (family === "anima") return base === "anima" ? "ok" : "bad";
  if (family === "sdxl")
    return base === "illustrious" || base === "sdxl" ? "ok" : "bad";
  return "none";
}

const thumbCache = new Map<string, string | null>();
const thumbPending = new Map<string, Promise<string | null>>();

function useLoraThumb(path: string, hasThumbnail: boolean) {
  const [thumb, setThumb] = useState<string | null | undefined>(() =>
    thumbCache.has(path) ? thumbCache.get(path) : undefined
  );

  useEffect(() => {
    if (!hasThumbnail) {
      setThumb(null);
      return;
    }
    if (thumbCache.has(path)) {
      setThumb(thumbCache.get(path) ?? null);
      return;
    }
    let alive = true;
    let pending = thumbPending.get(path);
    if (!pending) {
      pending = api
        .getLoraThumbnail(path)
        .then((res) => {
          thumbCache.set(path, res ?? null);
          thumbPending.delete(path);
          return res ?? null;
        })
        .catch(() => {
          thumbCache.set(path, null);
          thumbPending.delete(path);
          return null;
        });
      thumbPending.set(path, pending);
    }
    pending.then((res) => {
      if (alive) setThumb(res);
    });
    return () => {
      alive = false;
    };
  }, [path, hasThumbnail]);

  return thumb;
}

function useCivitaiInfo(path: string, enabled: boolean) {
  const [info, setInfo] = useState<CivitaiInfo | null | undefined>(() =>
    enabled ? getCachedCivitai(path) : undefined
  );

  useEffect(() => {
    if (!enabled || !path) {
      setInfo(undefined);
      return;
    }
    const cached = getCachedCivitai(path);
    if (cached !== undefined) {
      setInfo(cached);
      return;
    }
    let alive = true;
    void fetchCivitaiInfo(path).then((res) => {
      if (alive) setInfo(res);
    });
    return () => {
      alive = false;
    };
  }, [path, enabled]);

  return enabled ? info ?? null : null;
}

function LoraThumb({
  entry,
  rounded = "rounded-lg",
  large = false,
  civitaiEnabled = false,
  children,
}: {
  entry: LoraIndexEntry;
  rounded?: string;
  large?: boolean;
  civitaiEnabled?: boolean;
  children?: React.ReactNode;
}) {
  const localThumb = useLoraThumb(entry.path, entry.hasThumbnail && !entry.missing);
  const [inView, setInView] = useState(large);
  const holderRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!civitaiEnabled || large || localThumb) return;
    const el = holderRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: "120px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [civitaiEnabled, large, localThumb]);

  const shouldFetchCivitai =
    civitaiEnabled &&
    !entry.missing &&
    localThumb === null &&
    (large || inView);
  const civitai = useCivitaiInfo(entry.path, shouldFetchCivitai);
  const remoteUrl =
    civitaiEnabled && !localThumb && civitai?.images?.length
      ? civitaiImageUrl(civitai.images[0], large ? 900 : 450)
      : null;
  const thumb = localThumb || remoteUrl;

  return (
    <div
      ref={holderRef}
      className={`relative w-full overflow-hidden ${rounded} ${
        large ? "aspect-[4/3]" : "aspect-[3/4]"
      }`}
      style={
        entry.missing
          ? {
              background:
                "repeating-linear-gradient(135deg,#1c1d24 0 8px,#17181e 8px 16px)",
            }
          : { background: gradientFor(entry.name) }
      }
    >
      {thumb ? (
        <img
          src={thumb}
          alt={entry.name}
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <>
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(120px 90px at 25% 18%, rgba(255,255,255,.28), transparent 65%), radial-gradient(100px 120px at 82% 88%, rgba(0,0,0,.35), transparent 70%)",
            }}
          />
          <div className="absolute inset-0 grid place-items-center text-white/35">
            {entry.missing ? (
              <AlertTriangle
                className={large ? "h-9 w-9 text-red-400" : "h-6 w-6 text-red-400"}
              />
            ) : (
              <span
                className={
                  large
                    ? "text-4xl font-semibold"
                    : "text-2xl font-semibold"
                }
              >
                {(entry.name || "?").trim().charAt(0).toUpperCase()}
              </span>
            )}
          </div>
        </>
      )}
      {children}
    </div>
  );
}

const LEFT_PREF_KEY = "sngtoo.loraBrowser.leftOpen";
const RIGHT_PREF_KEY = "sngtoo.loraBrowser.rightOpen";

function readPref(key: string): boolean {
  try {
    const v = localStorage.getItem(key);
    return v === null ? true : v === "1";
  } catch {
    return true;
  }
}

export function LoraBrowser({
  t,
  entries,
  loading,
  error,
  scannedAt,
  currentFamily,
  currentModelLabel,
  civitaiEnabled = false,
  selectedLoras,
  onToggle,
  onWeightChange,
  onRemove,
  onInsertTrigger,
  onFavoriteChange,
  onRefresh,
  onClose,
}: Props) {
  const [query, setQuery] = useState("");
  const [favOnly, setFavOnly] = useState(false);
  const [recentOnly, setRecentOnly] = useState(false);
  const [baseFilter, setBaseFilter] = useState("all");
  const [folderFilter, setFolderFilter] = useState("all");
  const [matchOnly, setMatchOnly] = useState(true);
  const [sort, setSort] = useState<"recent" | "name" | "size" | "modified">(
    "recent"
  );
  const [view, setView] = useState<"grid" | "list">("grid");
  const [detailPath, setDetailPath] = useState<string | null>(null);
  const [leftOpen, setLeftOpen] = useState(() => readPref(LEFT_PREF_KEY));
  const [rightOpen, setRightOpen] = useState(() => readPref(RIGHT_PREF_KEY));
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(LEFT_PREF_KEY, leftOpen ? "1" : "0");
    } catch {
      // ignore storage errors
    }
  }, [leftOpen]);
  useEffect(() => {
    try {
      localStorage.setItem(RIGHT_PREF_KEY, rightOpen ? "1" : "0");
    } catch {
      // ignore storage errors
    }
  }, [rightOpen]);

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const selectedMap = useMemo(() => {
    const map = new Map<string, LoraSelection>();
    for (const l of selectedLoras) map.set(l.path, l);
    return map;
  }, [selectedLoras]);

  const entryByPath = useMemo(() => {
    const map = new Map<string, LoraIndexEntry>();
    for (const e of entries) map.set(e.path, e);
    return map;
  }, [entries]);

  const canMatchFamily =
    currentFamily === "anima" || currentFamily === "sdxl";

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = entries.filter((e) => {
      if (favOnly && !e.favorite) return false;
      if (recentOnly && !e.lastUsed) return false;
      if (baseFilter !== "all" && e.baseModel !== baseFilter) return false;
      if (folderFilter !== "all") {
        const top = e.folder.split("/")[0] || "";
        if (top !== folderFilter) return false;
      }
      if (matchOnly && canMatchFamily) {
        if (compatStatus(e.baseModel, currentFamily) !== "ok") return false;
      }
      if (q) {
        const hay = `${e.name} ${e.folder} ${e.relativePath} ${e.triggers.join(
          " "
        )}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const sorted = [...list];
    sorted.sort((a, b) => {
      if (a.missing !== b.missing) return a.missing ? 1 : -1;
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "size") return b.sizeBytes - a.sizeBytes;
      if (sort === "modified") return b.modifiedTs - a.modifiedTs;
      return (
        (b.lastUsed ?? 0) - (a.lastUsed ?? 0) ||
        a.name.localeCompare(b.name)
      );
    });
    return sorted;
  }, [
    entries,
    query,
    favOnly,
    recentOnly,
    baseFilter,
    folderFilter,
    matchOnly,
    canMatchFamily,
    currentFamily,
    sort,
  ]);

  const folders = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of entries) {
      const top = e.folder.split("/")[0] || "";
      counts.set(top, (counts.get(top) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [entries]);

  const baseCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of entries) {
      if (e.missing) continue;
      counts.set(e.baseModel, (counts.get(e.baseModel) ?? 0) + 1);
    }
    return counts;
  }, [entries]);

  const activeEntry = useMemo(() => {
    if (detailPath) {
      const hit = entryByPath.get(detailPath);
      if (hit) return hit;
    }
    return filtered[0] ?? entries[0] ?? null;
  }, [detailPath, entryByPath, filtered, entries]);

  const activeSelection = activeEntry
    ? selectedMap.get(activeEntry.path) ?? null
    : null;

  const activeCivitai = useCivitaiInfo(
    activeEntry?.path ?? "",
    civitaiEnabled && !!activeEntry && !activeEntry.missing
  );
  const detailTriggers = activeEntry
    ? activeEntry.triggers.length > 0
      ? activeEntry.triggers
      : activeCivitai?.trainedWords ?? []
    : [];

  const selectedItems = useMemo(() => {
    return selectedLoras.map((l) => {
      const entry = entryByPath.get(l.path);
      return {
        selection: l,
        entry,
        name: entry?.name ?? l.path.split(/[\\/]/).pop()?.replace(/\.safetensors$/i, "") ?? l.path,
        missing: entry ? entry.missing : false,
      };
    });
  }, [selectedLoras, entryByPath]);

  const handleCardClick = (entry: LoraIndexEntry) => {
    setDetailPath(entry.path);
    if (!entry.missing) onToggle(entry.path);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-[86vh] max-h-[840px] w-full max-w-[1220px] flex-col overflow-hidden rounded-xl border border-white/10 bg-[#15171d] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center gap-2 border-b border-white/8 px-4 py-2.5">
          <button
            type="button"
            onClick={() => setLeftOpen((v) => !v)}
            title={t.loraShowLeft}
            className="rounded-md p-1 text-zinc-400 hover:bg-white/5 hover:text-white"
          >
            {leftOpen ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" />
            )}
          </button>
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <span className="text-indigo-400">▤</span>
            {t.loraBrowser}
            <span className="text-xs font-normal text-zinc-500">
              {entries.length}
            </span>
          </div>
          {scannedAt && (
            <span className="hidden text-2xs text-zinc-600 sm:inline">
              {t.loraScanInfo} {new Date(scannedAt).toLocaleTimeString()}
            </span>
          )}
          <div className="flex-1" />
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            title={t.loraRescan}
            className="rounded-md p-1 text-zinc-400 hover:bg-white/5 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <div className="inline-flex overflow-hidden rounded-md border border-white/10">
            <button
              type="button"
              title={t.loraGrid}
              onClick={() => setView("grid")}
              className={`px-2 py-1 ${
                view === "grid"
                  ? "bg-indigo-500/25 text-indigo-200"
                  : "bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Grid2x2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title={t.loraList}
              onClick={() => setView("list")}
              className={`px-2 py-1 ${
                view === "list"
                  ? "bg-indigo-500/25 text-indigo-200"
                  : "bg-white/[0.02] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setRightOpen((v) => !v)}
            title={t.loraShowRight}
            className="rounded-md p-1 text-zinc-400 hover:bg-white/5 hover:text-white"
          >
            {rightOpen ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1">
          {leftOpen && (
            <aside className="flex w-44 shrink-0 flex-col gap-3 overflow-y-auto border-r border-white/8 bg-[#0c0d11]/40 p-3">
              <div>
                <div className="mb-1 text-2xs font-medium tracking-wider text-zinc-500 uppercase">
                  {t.loraLibrary}
                </div>
                <FilterItem
                  active={!favOnly && !recentOnly}
                  label={t.all}
                  count={entries.length}
                  onClick={() => {
                    setFavOnly(false);
                    setRecentOnly(false);
                  }}
                />
                <FilterItem
                  active={favOnly}
                  label={`★ ${t.loraFavorites}`}
                  count={entries.filter((e) => e.favorite).length}
                  onClick={() => {
                    setFavOnly(true);
                    setRecentOnly(false);
                  }}
                />
                <FilterItem
                  active={recentOnly}
                  label={`◷ ${t.loraRecent}`}
                  count={entries.filter((e) => e.lastUsed).length}
                  onClick={() => {
                    setFavOnly(false);
                    setRecentOnly(true);
                  }}
                />
              </div>
              <div>
                <div className="mb-1 text-2xs font-medium tracking-wider text-zinc-500 uppercase">
                  {t.loraBaseModel}
                </div>
                <FilterItem
                  active={baseFilter === "all"}
                  label={t.all}
                  onClick={() => setBaseFilter("all")}
                />
                {["anima", "illustrious", "sdxl", "sd1", "unknown"].map((b) => (
                  <FilterItem
                    key={b}
                    active={baseFilter === b}
                    label={baseLabel(b, t)}
                    count={baseCounts.get(b) ?? 0}
                    onClick={() => setBaseFilter(b)}
                  />
                ))}
              </div>
              <div>
                <div className="mb-1 text-2xs font-medium tracking-wider text-zinc-500 uppercase">
                  {t.loraFolder}
                </div>
                <FilterItem
                  active={folderFilter === "all"}
                  label={t.all}
                  onClick={() => setFolderFilter("all")}
                />
                {folders.map(([folder, count]) => (
                  <FilterItem
                    key={folder || "__root"}
                    active={folderFilter === folder}
                    label={folder ? `${folder}/` : t.loraFolderRoot}
                    count={count}
                    onClick={() => setFolderFilter(folder)}
                  />
                ))}
              </div>
            </aside>
          )}

          {/* Gallery */}
          <section className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="flex shrink-0 flex-col gap-2 border-b border-white/8 px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[160px] flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                  <input
                    ref={searchRef}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t.loraSearchPlaceholder}
                    className="w-full rounded-md border border-white/10 bg-[#141720] py-1.5 pr-2 pl-8 text-xs text-zinc-100 outline-none focus:border-indigo-400/50"
                  />
                </div>
                {canMatchFamily && (
                  <button
                    type="button"
                    onClick={() => setMatchOnly((v) => !v)}
                    title={currentModelLabel}
                    className={`rounded-md border px-2 py-1.5 text-xs font-medium ${
                      matchOnly
                        ? "border-indigo-400/40 bg-indigo-500/15 text-indigo-200"
                        : "border-white/10 bg-white/5 text-zinc-400"
                    }`}
                  >
                    {matchOnly ? "✓ " : ""}
                    {t.loraMatchCurrent}
                  </button>
                )}
                <select
                  value={sort}
                  onChange={(e) =>
                    setSort(
                      e.target.value as "recent" | "name" | "size" | "modified"
                    )
                  }
                  className="rounded-md border border-white/10 bg-[#0c0d11] px-2 py-1.5 text-xs text-zinc-300 outline-none"
                >
                  <option value="recent">{t.loraSortRecent}</option>
                  <option value="name">{t.loraSortName}</option>
                  <option value="size">{t.loraSortSize}</option>
                  <option value="modified">{t.loraSortModified}</option>
                </select>
                <span className="text-2xs text-zinc-600">
                  {filtered.length} / {entries.length}
                </span>
              </div>
              {error && (
                <div className="rounded-md border border-red-500/30 bg-red-500/10 px-2 py-1 text-xs text-red-300">
                  {error}
                </div>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {loading && entries.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs text-zinc-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t.loraLoading}
                </div>
              ) : filtered.length === 0 ? (
                <div className="py-12 text-center text-xs text-zinc-600">
                  {t.loraEmpty}
                </div>
              ) : view === "grid" ? (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-2">
                  {filtered.map((entry) => {
                    const sel = selectedMap.get(entry.path) ?? null;
                    return (
                      <LoraCard
                        key={entry.path}
                        entry={entry}
                        t={t}
                        civitaiEnabled={civitaiEnabled}
                        selected={sel}
                        active={activeEntry?.path === entry.path}
                        onCardClick={() => handleCardClick(entry)}
                        onStar={() =>
                          onFavoriteChange(entry.path, !entry.favorite)
                        }
                        onTrigger={onInsertTrigger}
                        onWeight={(v) => onWeightChange(entry.path, v)}
                      />
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-col gap-1">
                  {filtered.map((entry) => {
                    const sel = selectedMap.get(entry.path) ?? null;
                    return (
                      <LoraListRow
                        key={entry.path}
                        entry={entry}
                        t={t}
                        civitaiEnabled={civitaiEnabled}
                        selected={sel}
                        active={activeEntry?.path === entry.path}
                        onCardClick={() => handleCardClick(entry)}
                        onStar={() =>
                          onFavoriteChange(entry.path, !entry.favorite)
                        }
                        onWeight={(v) => onWeightChange(entry.path, v)}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Detail panel */}
          {rightOpen && (
            <aside className="flex w-56 shrink-0 flex-col gap-2.5 overflow-y-auto border-l border-white/8 bg-[#0c0d11]/40 p-3">
              {activeEntry ? (
                <>
                  <LoraThumb
                    entry={activeEntry}
                    large
                    rounded="rounded-lg"
                    civitaiEnabled={civitaiEnabled}
                  />
                  <div>
                    <div className="text-sm font-semibold break-words text-white">
                      {activeEntry.name}
                    </div>
                    <div className="mt-0.5 text-2xs break-all text-zinc-500">
                      {activeEntry.relativePath || activeEntry.path}
                    </div>
                  </div>
                  {activeEntry.missing && (
                    <div className="rounded-md border border-red-500/30 bg-red-500/10 px-2 py-1.5 text-2xs text-red-300">
                      ⚠ {t.loraMissingHint}
                    </div>
                  )}
                  <div className="space-y-1 text-2xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-zinc-500">{t.loraBaseModel}</span>
                      <span className={baseTagClass(activeEntry.baseModel)}>
                        {baseLabel(activeEntry.baseModel, t)}
                      </span>
                    </div>
                    {currentFamily && (
                      <div className="flex justify-between gap-2">
                        <span className="text-zinc-500">
                          {currentModelLabel ?? t.loraMatchCurrent}
                        </span>
                        {(() => {
                          const compat = compatStatus(
                            activeEntry.baseModel,
                            currentFamily
                          );
                          if (compat === "none" || activeEntry.missing)
                            return <span className="text-zinc-500">—</span>;
                          return compat === "ok" ? (
                            <span className="text-emerald-300">
                              ✓ {t.loraCompatible}
                            </span>
                          ) : (
                            <span className="text-red-300">
                              ✕ {t.loraIncompatible}
                            </span>
                          );
                        })()}
                      </div>
                    )}
                    <div className="flex justify-between gap-2">
                      <span className="text-zinc-500">{t.loraSortSize}</span>
                      <span className="text-zinc-300">
                        {formatBytes(activeEntry.sizeBytes)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-zinc-500">
                        {t.loraSortModified}
                      </span>
                      <span className="text-zinc-300">
                        {activeEntry.modified || "—"}
                      </span>
                    </div>
                    {activeCivitai?.pageUrl && (
                      <div className="flex justify-between gap-2">
                        <span className="text-zinc-500">Civitai</span>
                        <button
                          type="button"
                          onClick={() =>
                            void api.openExternalUrl(activeCivitai.pageUrl)
                          }
                          title={t.loraOpenCivitai}
                          className="flex min-w-0 items-center gap-1 text-indigo-300 hover:text-indigo-200"
                        >
                          <span className="truncate">
                            {activeCivitai.modelName || t.loraOpenCivitai}
                          </span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </button>
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="mb-1 text-2xs font-medium tracking-wider text-zinc-500 uppercase">
                      {t.loraTriggers}
                    </div>
                    {detailTriggers.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {detailTriggers.map((tr) => (
                          <button
                            key={tr}
                            type="button"
                            onClick={() => onInsertTrigger(tr)}
                            className="rounded border border-pink-400/25 bg-pink-500/10 px-1.5 py-0.5 font-mono text-2xs text-pink-200 hover:bg-pink-500/20"
                          >
                            + {tr}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="text-2xs text-zinc-600">
                        {t.loraNoTriggers}
                      </div>
                    )}
                  </div>
                  {!activeEntry.missing && (
                    <>
                      <div className="rounded-lg border border-white/8 bg-[#101218] p-2">
                        <div className="mb-1 flex items-center justify-between text-2xs text-zinc-500">
                          <span>{t.loraWeight}</span>
                          <span className="font-mono text-indigo-300">
                            {(activeSelection?.multiplier ?? 0.8).toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-1}
                          max={2}
                          step={0.05}
                          value={activeSelection?.multiplier ?? 0.8}
                          onChange={(e) => {
                            const next = Number(e.target.value);
                            if (activeSelection) {
                              onWeightChange(activeEntry.path, next);
                            } else {
                              onToggle(activeEntry.path);
                              onWeightChange(activeEntry.path, next);
                            }
                          }}
                          className="h-1 w-full cursor-pointer"
                        />
                        <div className="mt-1.5 flex items-center justify-end">
                          <LoraWeightInput
                            value={activeSelection?.multiplier ?? 0.8}
                            onChange={(next) => {
                              if (activeSelection) {
                                onWeightChange(activeEntry.path, next);
                              } else {
                                onToggle(activeEntry.path);
                                onWeightChange(activeEntry.path, next);
                              }
                            }}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggle(activeEntry.path)}
                        className={`w-full rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                          activeSelection
                            ? "border border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10"
                            : "bg-indigo-500 text-white hover:bg-indigo-400"
                        }`}
                      >
                        {activeSelection ? t.loraRemove : `+ ${t.loraAdd}`}
                      </button>
                    </>
                  )}
                </>
              ) : (
                <div className="py-8 text-center text-2xs text-zinc-600">
                  {t.loraDetails}
                </div>
              )}
            </aside>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-white/8 bg-[#101218] px-3 py-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            <span className="text-2xs whitespace-nowrap text-zinc-400">
              {t.loraSelected}{" "}
              <b className="text-indigo-200">{selectedItems.length}</b>
            </span>
            {selectedItems.map(({ selection, name, missing }) => (
              <span
                key={selection.path}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-2xs ${
                  missing
                    ? "border-red-400/40 bg-red-500/10 text-red-300"
                    : "border-indigo-400/35 bg-indigo-500/15 text-indigo-200"
                }`}
                title={missing ? t.loraMissingHint : selection.path}
              >
                {missing && <AlertTriangle className="h-3 w-3" />}
                <span className={missing ? "line-through" : ""}>{name}</span>
                <b className="font-mono font-normal text-indigo-300">
                  {selection.multiplier.toFixed(2)}
                </b>
                <button
                  type="button"
                  onClick={() => onRemove(selection.path)}
                  className="text-indigo-300 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/10"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-400"
          >
            {t.loraDone}
          </button>
        </div>
      </div>
    </div>
  );
}

function FilterItem({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean;
  label: string;
  count?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs transition ${
        active
          ? "bg-indigo-500/20 font-medium text-indigo-200"
          : "text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
      }`}
    >
      <span className="truncate">{label}</span>
      {count !== undefined && (
        <span className="ml-1 shrink-0 text-2xs text-zinc-600">{count}</span>
      )}
    </button>
  );
}

function StarButton({
  entry,
  onStar,
}: {
  entry: LoraIndexEntry;
  onStar: () => void;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onStar();
      }}
      title={entry.favorite ? "★" : "☆"}
      className={`absolute top-1.5 right-1.5 z-10 grid h-6 w-6 place-items-center rounded-md bg-black/50 backdrop-blur-sm hover:bg-black/75 ${
        entry.favorite ? "text-amber-300" : "text-zinc-200"
      }`}
    >
      <Star className="h-3.5 w-3.5" fill={entry.favorite ? "currentColor" : "none"} />
    </button>
  );
}

function TriggerOverlay({
  entry,
  onTrigger,
}: {
  entry: LoraIndexEntry;
  onTrigger: (trigger: string) => void;
}) {
  if (entry.missing || entry.triggers.length === 0) return null;
  return (
    <div className="absolute inset-x-0 bottom-0 z-10 flex flex-wrap gap-1 bg-gradient-to-t from-black/85 to-transparent px-1.5 pt-6 pb-1.5 opacity-0 transition group-hover:opacity-100">
      {entry.triggers.slice(0, 3).map((tr) => (
        <button
          key={tr}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onTrigger(tr);
          }}
          className="rounded border border-pink-400/35 bg-pink-900/60 px-1 font-mono text-2xs text-pink-200 backdrop-blur-sm hover:bg-pink-800/70"
        >
          + {tr}
        </button>
      ))}
    </div>
  );
}

function LoraCard({
  entry,
  t,
  civitaiEnabled,
  selected,
  active,
  onCardClick,
  onStar,
  onTrigger,
  onWeight,
}: {
  entry: LoraIndexEntry;
  t: TranslationDict;
  civitaiEnabled: boolean;
  selected: LoraSelection | null;
  active: boolean;
  onCardClick: () => void;
  onStar: () => void;
  onTrigger: (trigger: string) => void;
  onWeight: (value: number) => void;
}) {
  return (
    <div
      onClick={onCardClick}
      className={`group cursor-pointer rounded-lg border p-1 transition ${
        selected
          ? "border-indigo-400/55 bg-indigo-500/10"
          : "border-transparent bg-white/[0.025] hover:bg-white/[0.06]"
      } ${active ? "ring-1 ring-white/20" : ""} ${
        entry.missing ? "opacity-80" : ""
      }`}
    >
      <LoraThumb entry={entry} civitaiEnabled={civitaiEnabled}>
        <StarButton entry={entry} onStar={onStar} />
        <span
          className={`absolute top-1.5 left-1.5 z-10 grid h-5 w-5 place-items-center rounded-md border text-2xs font-bold ${
            selected
              ? "border-indigo-400 bg-indigo-500 text-white"
              : "border-white/25 bg-black/50 text-transparent"
          }`}
        >
          ✓
        </span>
        <span
          className={`absolute bottom-1.5 left-1.5 z-10 rounded-full bg-black/60 px-1.5 py-0.5 text-2xs font-semibold backdrop-blur-sm ${
            entry.missing ? "text-red-300" : baseTagClass(entry.baseModel)
          }`}
        >
          {entry.missing ? t.loraMissing : baseLabel(entry.baseModel, t)}
        </span>
        <TriggerOverlay entry={entry} onTrigger={onTrigger} />
      </LoraThumb>
      <div className="px-0.5 pt-1.5 pb-0.5">
        <div
          className="truncate text-xs font-semibold text-zinc-100"
          title={entry.name}
        >
          {entry.name}
        </div>
        <div className="mt-0.5 flex justify-between gap-1 text-2xs text-zinc-500">
          <span className="truncate">{entry.folder || t.loraFolderRoot}/</span>
          <span className="shrink-0">{formatBytes(entry.sizeBytes)}</span>
        </div>
        {selected && !entry.missing && (
          <div className="mt-1 flex items-center gap-1.5">
            <input
              type="range"
              min={-1.5}
              max={2}
              step={0.05}
              value={selected.multiplier}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => onWeight(Number(e.target.value))}
              className="h-1 min-w-0 flex-1 cursor-pointer"
            />
            <span className="w-8 text-right font-mono text-2xs text-indigo-300">
              {selected.multiplier.toFixed(2)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function LoraListRow({
  entry,
  t,
  civitaiEnabled,
  selected,
  active,
  onCardClick,
  onStar,
  onWeight,
}: {
  entry: LoraIndexEntry;
  t: TranslationDict;
  civitaiEnabled: boolean;
  selected: LoraSelection | null;
  active: boolean;
  onCardClick: () => void;
  onStar: () => void;
  onWeight: (value: number) => void;
}) {
  return (
    <div
      onClick={onCardClick}
      className={`flex cursor-pointer items-center gap-3 rounded-lg border p-1.5 transition ${
        selected
          ? "border-indigo-400/55 bg-indigo-500/10"
          : "border-transparent bg-white/[0.025] hover:bg-white/[0.06]"
      } ${active ? "ring-1 ring-white/20" : ""}`}
    >
      <div className="relative w-11 shrink-0">
        <LoraThumb entry={entry} rounded="rounded-md" civitaiEnabled={civitaiEnabled}>
          <StarButton entry={entry} onStar={onStar} />
        </LoraThumb>
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs font-semibold text-zinc-100">
          {entry.name}
        </div>
        <div className="truncate text-2xs text-zinc-500">
          {entry.folder || t.loraFolderRoot}/ · {formatBytes(entry.sizeBytes)} ·{" "}
          <span className={entry.missing ? "text-red-300" : baseTagClass(entry.baseModel)}>
            {entry.missing ? t.loraMissing : baseLabel(entry.baseModel, t)}
          </span>
        </div>
      </div>
      {selected && !entry.missing && (
        <div className="flex w-28 shrink-0 items-center gap-1.5">
          <input
            type="range"
            min={-1.5}
            max={2}
            step={0.05}
            value={selected.multiplier}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onWeight(Number(e.target.value))}
            className="h-1 min-w-0 flex-1 cursor-pointer"
          />
          <span className="w-8 text-right font-mono text-2xs text-indigo-300">
            {selected.multiplier.toFixed(2)}
          </span>
        </div>
      )}
    </div>
  );
}

