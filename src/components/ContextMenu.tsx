import { useEffect, useLayoutEffect, useRef, useState } from "react";

export interface ContextMenuItem {
  label?: string;
  shortcut?: string;
  disabled?: boolean;
  danger?: boolean;
  separator?: boolean;
  onSelect?: () => void;
}

export interface ContextMenuState {
  x: number;
  y: number;
  items: ContextMenuItem[];
}

interface ContextMenuProps {
  menu: ContextMenuState | null;
  onClose: () => void;
}

export function ContextMenu({ menu, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });

  useLayoutEffect(() => {
    if (!menu) return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(8, Math.min(menu.x, window.innerWidth - rect.width - 8));
    const y = Math.max(8, Math.min(menu.y, window.innerHeight - rect.height - 8));
    setPos({ x, y });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onClose);
    window.addEventListener("blur", onClose);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("blur", onClose);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  return (
    <>
      <div
        aria-hidden="true"
        className="fixed inset-0 z-[119]"
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }}
      />
      <div
        ref={ref}
        role="menu"
        style={{ left: pos.x, top: pos.y }}
        onContextMenu={(e) => e.preventDefault()}
        className="fixed z-[120] min-w-[180px] rounded-lg border border-white/12 bg-[#161922] p-1 shadow-2xl"
      >
      {menu.items.map((item, idx) =>
        item.separator ? (
          <div key={`sep-${idx}`} className="my-1 border-t border-white/8" />
        ) : (
          <button
            key={`${item.label}-${idx}`}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            onClick={() => {
              if (item.disabled) return;
              onClose();
              item.onSelect?.();
            }}
            className={`flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-xs whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-40 ${
              item.danger
                ? "text-red-300 hover:bg-red-500/20 hover:text-red-200 disabled:hover:bg-transparent disabled:hover:text-red-300"
                : "text-zinc-200 hover:bg-indigo-500/20 hover:text-white disabled:hover:bg-transparent disabled:hover:text-zinc-200"
            }`}
          >
            <span>{item.label}</span>
            {item.shortcut && (
              <span className="shrink-0 font-mono text-2xs text-zinc-500">
                {item.shortcut}
              </span>
            )}
          </button>
        )
      )}
      </div>
    </>
  );
}
