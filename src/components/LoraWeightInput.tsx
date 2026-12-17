import { useEffect, useState } from "react";

export function LoraWeightInput({
  value,
  onChange,
  className,
}: {
  value: number;
  onChange: (next: number) => void;
  className?: string;
}) {
  const [text, setText] = useState(() => value.toFixed(2));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(value.toFixed(2));
    }
  }, [value, focused]);

  const commit = (raw: string) => {
    const parsed = Number.parseFloat(raw.trim());
    if (Number.isFinite(parsed)) {
      const clamped = Math.round(Math.min(3, Math.max(-3, parsed)) * 100) / 100;
      onChange(clamped);
      setText(clamped.toFixed(2));
    } else {
      setText(value.toFixed(2));
    }
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label="LoRA weight"
      value={text}
      onFocus={(e) => {
        setFocused(true);
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const nextText = e.target.value;
        setText(nextText);
        if (/^-?\d*\.?\d+$/.test(nextText.trim())) {
          const parsed = Number.parseFloat(nextText);
          if (Number.isFinite(parsed)) {
            onChange(Math.min(3, Math.max(-3, parsed)));
          }
        }
      }}
      onBlur={() => {
        setFocused(false);
        commit(text);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          commit(text);
          e.currentTarget.blur();
        } else if (e.key === "Escape") {
          setText(value.toFixed(2));
          e.currentTarget.blur();
        }
      }}
      className={
        className ??
        "w-14 rounded border border-white/10 bg-[#0c0d11] px-1.5 py-0.5 text-right font-mono text-xs text-indigo-300 outline-none focus:border-indigo-400/60"
      }
    />
  );
}
