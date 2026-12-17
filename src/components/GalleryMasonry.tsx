import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import {
  ImagePlus,
  Paintbrush,
  RotateCcw,
  Trash2,
  Wand2,
} from "lucide-react";
import type { TranslationDict } from "../i18n";
import type { GalleryItem } from "../types";

interface GalleryMasonryProps {
  items: GalleryItem[];
  activeId?: string | null;
  t: TranslationDict;
  onOpen: (item: GalleryItem) => void;
  onApplySettings: (item: GalleryItem) => void;
  onSendToImg2Img: (item: GalleryItem) => void;
  onOpenInInpaint: (item: GalleryItem) => void;
  onRefine: (item: GalleryItem) => void;
  onDelete: (item: GalleryItem) => void;
  onItemContextMenu?: (item: GalleryItem, x: number, y: number) => void;
}

const GAP_PX = 12;
const TARGET_COL_WIDTH = 250;
const MIN_COLS = 2;
const MAX_COLS = 7;
// Estimated footer + gap height expressed as a fraction of one column width.
const FOOTER_HEIGHT_RATIO = 0.24;

function computeColumnCount(width: number): number {
  if (width <= 0) return 4;
  return Math.max(
    MIN_COLS,
    Math.min(MAX_COLS, Math.floor((width + GAP_PX) / (TARGET_COL_WIDTH + GAP_PX)))
  );
}

export function GalleryMasonry({
  items,
  activeId,
  t,
  onOpen,
  onApplySettings,
  onSendToImg2Img,
  onOpenInInpaint,
  onRefine,
  onDelete,
  onItemContextMenu,
}: GalleryMasonryProps) {
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [colCount, setColCount] = useState(4);

  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;

    const update = (width: number) => {
      const next = computeColumnCount(width);
      setColCount((prev) => (prev === next ? prev : next));
    };

    update(el.clientWidth);

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        update(entry.contentRect.width);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const columns = useMemo(() => {
    const cols: GalleryItem[][] = Array.from({ length: colCount }, () => []);
    const heights = new Array<number>(colCount).fill(0);

    for (const item of items) {
      let shortest = 0;
      for (let i = 1; i < colCount; i++) {
        if (heights[i] < heights[shortest]) {
          shortest = i;
        }
      }
      cols[shortest].push(item);

      const w = item.meta?.width;
      const h = item.meta?.height;
      const aspect =
        w && h && w > 0 && h > 0 ? Math.max(0.35, Math.min(3.0, h / w)) : 1.25;
      heights[shortest] += aspect + FOOTER_HEIGHT_RATIO;
    }

    return cols;
  }, [items, colCount]);

  return (
    <div className="flex-1 overflow-y-auto p-4">
      <div ref={innerRef} className="flex w-full items-start gap-3">
        {columns.map((col, colIndex) => (
          <div key={colIndex} className="flex min-w-0 flex-1 flex-col gap-3">
            {col.map((item) => {
              const isSelected = activeId === item.id;
              return (
                <div
                  key={item.id}
                  onContextMenu={(e) => {
                    if (!onItemContextMenu) return;
                    e.preventDefault();
                    e.stopPropagation();
                    onItemContextMenu(item, e.clientX, e.clientY);
                  }}
                  className={`group relative flex flex-col overflow-hidden rounded-xl border bg-[#12141a] transition hover:border-indigo-400/40 ${
                    isSelected ? "border-indigo-400/50" : "border-white/8"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onOpen(item)}
                    className="block w-full overflow-hidden bg-black/30 text-left"
                  >
                    <img
                      src={convertFileSrc(item.filePath)}
                      alt={item.fileName}
                      width={item.meta?.width || undefined}
                      height={item.meta?.height || undefined}
                      loading="lazy"
                      decoding="async"
                      className="block h-auto w-full transition duration-200 group-hover:scale-[1.02]"
                    />
                  </button>
                  <div className="space-y-1 p-2">
                    <div className="truncate text-sm font-medium text-zinc-200">
                      {item.meta?.modelLabel ?? item.fileName}
                    </div>
                    <div className="truncate text-xs text-zinc-500">
                      {item.meta?.prompt || t.noMetadata}
                    </div>
                  </div>
                  <div className="absolute top-1.5 right-1.5 flex gap-1 opacity-0 transition group-hover:opacity-100">
                    {item.meta && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onApplySettings(item);
                        }}
                        className="rounded bg-black/75 p-1 text-indigo-200 backdrop-blur-sm hover:bg-indigo-500 hover:text-white"
                        title={t.applySettings}
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSendToImg2Img(item);
                      }}
                      className="rounded bg-black/75 p-1 text-zinc-200 backdrop-blur-sm hover:bg-sky-500"
                      title={t.modeImg2Img}
                    >
                      <ImagePlus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenInInpaint(item);
                      }}
                      className="rounded bg-black/75 p-1 text-zinc-200 backdrop-blur-sm hover:bg-indigo-500"
                      title={t.modeInpaint}
                    >
                      <Paintbrush className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRefine(item);
                      }}
                      className="rounded bg-black/75 p-1 text-zinc-200 backdrop-blur-sm hover:bg-indigo-500"
                      title={t.modeRefine}
                    >
                      <Wand2 className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(item);
                      }}
                      className="rounded bg-black/75 p-1 text-zinc-200 backdrop-blur-sm hover:bg-red-500"
                      title={t.delete}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
