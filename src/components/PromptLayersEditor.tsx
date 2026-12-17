import { useState, type ReactNode, type RefObject } from "react";
import {
  Copy,
  FoldVertical,
  GripVertical,
  Lock,
  Plus,
  Trash2,
  Unlock,
  UnfoldVertical,
} from "lucide-react";
import type { PromptLayer } from "../types";
import { toggleLineComments } from "../utils/promptComments";
import { createPromptLayer, layerSummary } from "../utils/promptLayers";

export interface PromptLayerLabels {
  add: string;
  collapseAll: string;
  expandAll: string;
  newName: string;
  copySuffix: string;
  duplicate: string;
  delete: string;
  lock: string;
  unlock: string;
  empty: string;
  namePlaceholder: string;
}

interface PromptLayersEditorProps {
  label: string;
  layers: PromptLayer[];
  onChange: (next: PromptLayer[]) => void;
  placeholder?: string;
  labels: PromptLayerLabels;
  headerLeftExtra?: ReactNode;
  headerActionsExtra?: ReactNode;
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
  dragLabel?: string;
  active?: boolean;
  onActivate?: () => void;
}

export function PromptLayersEditor({
  label,
  layers,
  onChange,
  placeholder,
  labels,
  headerLeftExtra,
  headerActionsExtra,
  textareaRef,
  dragLabel,
  active = true,
  onActivate,
}: PromptLayersEditorProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const selected =
    layers.find((l) => l.id === selectedId) ?? layers[0] ?? null;
  const anyExpanded = layers.some((l) => !l.locked && !l.collapsed);

  const updateLayer = (id: string, patch: Partial<PromptLayer>) => {
    onChange(layers.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const selectRow = (layer: PromptLayer) => {
    if (selected?.id === layer.id) {
      updateLayer(layer.id, { collapsed: !layer.collapsed });
      return;
    }
    setSelectedId(layer.id);
    if (layer.collapsed) {
      updateLayer(layer.id, { collapsed: false });
    }
  };

  const addLayer = () => {
    const base = labels.newName;
    let name = base;
    let n = 2;
    const existing = new Set(layers.map((l) => l.name));
    while (existing.has(name)) {
      name = `${base} ${n++}`;
    }
    const next = createPromptLayer(name, "");
    onChange([...layers, next]);
    setSelectedId(next.id);
  };

  const duplicateLayer = (layer: PromptLayer) => {
    const idx = layers.findIndex((l) => l.id === layer.id);
    if (idx < 0) return;
    const copy = createPromptLayer(
      `${layer.name} ${labels.copySuffix}`.trim(),
      layer.content,
      { enabled: layer.enabled, locked: false, collapsed: false }
    );
    const next = [...layers];
    next.splice(idx + 1, 0, copy);
    onChange(next);
    setSelectedId(copy.id);
  };

  const deleteLayer = (layer: PromptLayer) => {
    if (layer.locked) return;
    const idx = layers.findIndex((l) => l.id === layer.id);
    if (idx < 0) return;
    const rest = layers.filter((l) => l.id !== layer.id);
    if (rest.length === 0) {
      const fresh = createPromptLayer(labels.newName, "");
      onChange([fresh]);
      setSelectedId(fresh.id);
      return;
    }
    onChange(rest);
    const neighbor = rest[Math.min(idx, rest.length - 1)];
    if (neighbor) setSelectedId(neighbor.id);
  };

  const toggleAllCollapsed = () => {
    const collapse = anyExpanded;
    onChange(
      layers.map((l) => (l.locked ? l : { ...l, collapsed: collapse }))
    );
  };

  const canDropOn = (fromId: string, toId: string) => {
    if (fromId === toId) return false;
    const fromIdx = layers.findIndex((l) => l.id === fromId);
    const toIdx = layers.findIndex((l) => l.id === toId);
    if (fromIdx < 0 || toIdx < 0) return false;
    if (layers[fromIdx].locked || layers[toIdx].locked) return false;
    const lo = Math.min(fromIdx, toIdx);
    const hi = Math.max(fromIdx, toIdx);
    for (let i = lo; i <= hi; i += 1) {
      if (layers[i].locked) return false;
    }
    return true;
  };

  const handleDrop = (target: PromptLayer) => {
    const fromId = draggingId;
    setDraggingId(null);
    setDragOverId(null);
    if (!fromId || !canDropOn(fromId, target.id)) return;
    const fromIdx = layers.findIndex((l) => l.id === fromId);
    const toIdx = layers.findIndex((l) => l.id === target.id);
    if (fromIdx < 0 || toIdx < 0) return;
    const next = [...layers];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onChange(next);
  };

  return (
    <div onMouseDownCapture={() => onActivate?.()} onFocusCapture={() => onActivate?.()}>
      <div className="relative mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-medium tracking-wide text-zinc-400">
            {label}
          </span>
          {headerLeftExtra}
        </div>
        <div className="flex items-center gap-1">
          {headerActionsExtra}
          <button
            type="button"
            onClick={toggleAllCollapsed}
            title={anyExpanded ? labels.collapseAll : labels.expandAll}
            aria-label={anyExpanded ? labels.collapseAll : labels.expandAll}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-zinc-400 transition hover:bg-white/5 hover:text-zinc-200"
          >
            {anyExpanded ? (
              <FoldVertical className="h-3 w-3" />
            ) : (
              <UnfoldVertical className="h-3 w-3" />
            )}
            {anyExpanded ? labels.collapseAll : labels.expandAll}
          </button>
          <button
            type="button"
            onClick={addLayer}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-indigo-300 transition hover:bg-white/5 hover:text-indigo-200"
          >
            <Plus className="h-3 w-3" />
            {labels.add}
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-white/8 bg-[#0f1116]">
        {layers.map((layer) => {
          const isSelected = active && selected?.id === layer.id;
          const summary = layerSummary(layer);
          return (
            <div
              key={layer.id}
              onDragOver={(e) => {
                if (draggingId && canDropOn(draggingId, layer.id)) {
                  e.preventDefault();
                  setDragOverId(layer.id);
                }
              }}
              onDragLeave={() => {
                if (dragOverId === layer.id) setDragOverId(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                handleDrop(layer);
              }}
              className={`flex min-h-[36px] items-center gap-2 px-2 py-1.5 transition ${
                isSelected ? "bg-indigo-500/10 shadow-[inset_2px_0_0_#818cf8]" : ""
              } ${
                dragOverId === layer.id && draggingId !== layer.id
                  ? "ring-1 ring-indigo-400/50 ring-inset"
                  : ""
              } ${draggingId === layer.id ? "opacity-50" : ""} ${
                layers.length > 1 ? "border-b border-white/6 last:border-b-0" : ""
              }`}
            >
              <span
                draggable={!layer.locked}
                onDragStart={(e) => {
                  if (layer.locked) {
                    e.preventDefault();
                    return;
                  }
                  setDraggingId(layer.id);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", layer.id);
                }}
                onDragEnd={() => {
                  setDraggingId(null);
                  setDragOverId(null);
                }}
                title={dragLabel}
                className={`flex h-5 w-4 shrink-0 items-center justify-center ${
                  layer.locked
                    ? "cursor-not-allowed text-zinc-700"
                    : "cursor-grab text-zinc-600 hover:text-zinc-400 active:cursor-grabbing"
                }`}
              >
                <GripVertical className="h-3.5 w-3.5" />
              </span>

              <button
                type="button"
                role="switch"
                aria-checked={layer.enabled}
                aria-label={`${layer.name} ${layer.enabled ? "on" : "off"}`}
                onClick={() => updateLayer(layer.id, { enabled: !layer.enabled })}
                className={`relative h-4 w-7 shrink-0 rounded-full transition ${
                  layer.enabled ? "bg-indigo-500" : "bg-[#2c303b]"
                }`}
              >
                <span
                  className={`absolute top-0.5 h-3 w-3 rounded-full transition ${
                    layer.enabled
                      ? "right-0.5 bg-white"
                      : "left-0.5 bg-zinc-400"
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={() => selectRow(layer)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <span
                  className={`max-w-[45%] shrink-0 truncate text-xs font-medium ${
                    layer.enabled ? "text-zinc-100" : "text-zinc-500"
                  }`}
                >
                  {layer.name}
                </span>
                <span
                  className={`min-w-0 flex-1 truncate text-xs ${
                    layer.enabled
                      ? "text-zinc-500"
                      : "text-zinc-600 line-through opacity-70"
                  }`}
                >
                  {summary || labels.empty}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  updateLayer(layer.id, { locked: !layer.locked })
                }
                title={layer.locked ? labels.unlock : labels.lock}
                aria-label={layer.locked ? labels.unlock : labels.lock}
                aria-pressed={layer.locked}
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition hover:bg-white/6 ${
                  layer.locked
                    ? "text-amber-400"
                    : "text-zinc-600 hover:text-zinc-300"
                }`}
              >
                {layer.locked ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <Unlock className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          );
        })}
      </div>

      {selected && !selected.collapsed && (
        <div
          className={`mt-2 rounded-lg border bg-[#0f1116] p-2 ${
            active ? "border-indigo-400/30" : "border-white/10"
          }`}
        >
          <div className="mb-2 flex items-center gap-1.5">
            <span
              className={`flex h-5 w-4 shrink-0 items-center justify-center ${
                selected.locked ? "text-zinc-700" : "text-zinc-600"
              }`}
            >
              <GripVertical className="h-3.5 w-3.5" />
            </span>
            <div
              title={labels.namePlaceholder}
              className={`flex min-w-0 flex-1 items-center gap-1 rounded-md border px-1.5 py-0.5 transition ${
                selected.locked
                  ? "border-white/6 bg-transparent opacity-60"
                  : "border-white/10 bg-[#0c0d11] focus-within:border-indigo-400/60"
              }`}
            >
              <input
                value={selected.name}
                readOnly={selected.locked}
                disabled={selected.locked}
                onChange={(e) =>
                  updateLayer(selected.id, { name: e.target.value })
                }
                placeholder={labels.namePlaceholder}
                aria-label={labels.namePlaceholder}
                className="min-w-0 flex-1 bg-transparent text-xs font-medium text-zinc-100 outline-none placeholder-zinc-600 disabled:cursor-not-allowed"
              />
            </div>
            <button
              type="button"
              onClick={() => duplicateLayer(selected)}
              title={labels.duplicate}
              aria-label={labels.duplicate}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-zinc-500 transition hover:bg-white/6 hover:text-zinc-200"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => deleteLayer(selected)}
              disabled={selected.locked}
              title={labels.delete}
              aria-label={labels.delete}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-zinc-500 transition hover:bg-white/6 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-zinc-500"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                updateLayer(selected.id, { locked: !selected.locked })
              }
              title={selected.locked ? labels.unlock : labels.lock}
              aria-label={selected.locked ? labels.unlock : labels.lock}
              aria-pressed={selected.locked}
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition hover:bg-white/6 ${
                selected.locked
                  ? "text-amber-400"
                  : "text-zinc-500 hover:text-zinc-200"
              }`}
            >
              {selected.locked ? (
                <Lock className="h-3.5 w-3.5" />
              ) : (
                <Unlock className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
          <textarea
            ref={textareaRef}
            rows={4}
            value={selected.content}
            readOnly={selected.locked}
            disabled={selected.locked}
            onChange={(e) =>
              updateLayer(selected.id, { content: e.target.value })
            }
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "/") {
                e.preventDefault();
                if (selected.locked) return;
                const el = e.currentTarget;
                const next = toggleLineComments(
                  selected.content,
                  el.selectionStart,
                  el.selectionEnd
                );
                updateLayer(selected.id, { content: next.value });
                requestAnimationFrame(() => {
                  el.setSelectionRange(next.selStart, next.selEnd);
                });
              }
            }}
            placeholder={placeholder}
            className={`block min-h-[76px] w-full resize-y rounded-lg border border-white/10 bg-[#0c0d11] p-2.5 text-xs leading-relaxed text-zinc-100 placeholder-zinc-600 outline-none focus:border-indigo-400/60 disabled:cursor-not-allowed disabled:opacity-70 disabled:focus:border-white/10 ${
              selected.locked ? "text-zinc-400" : ""
            }`}
          />
        </div>
      )}
    </div>
  );
}
