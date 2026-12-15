export const UI_SCALE_OPTIONS = [0.9, 1, 1.15, 1.3] as const;

export function normalizeUiScale(v?: number | null): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return 1;
  return Math.min(1.6, Math.max(0.8, v));
}

/** Applies the font-size multiplier consumed by the `--text-*` theme tokens. */
export function applyUiScale(v?: number | null) {
  document.documentElement.style.setProperty(
    "--ui-scale",
    String(normalizeUiScale(v)),
  );
}
