# Agent Guidelines

## Interaction

- The user may not be at the computer. Never ask them to "look at the window" or check something locally; capture a screenshot or attach the output file and show it in chat.
- When asked to mock UI, show the mockup visually first and wait for the user's choice before implementing.

## UI design

- Keep the UI minimal: let the layout and existing affordances explain themselves.
- Do not add redundant icons (e.g. a pencil next to an input box that already looks editable), counts (layer count, character count), or helper text.
- Only one active/focused section should show selection highlight at a time.

## UI copy & parentheses

Do not use parentheses for explanatory asides, defaults, or obvious behavior in UI strings. Rewrite them as plain sentences or remove them.

- Avoid: `開啟或關閉內建 MCP 伺服器（立即生效）` → `開啟或關閉內建 MCP 伺服器`
- Avoid: `TAESD 預覽模型（選填）` → `TAESD 預覽模型`
- Avoid: `臉部專用提示詞（留空則自動）` → `臉部專用提示詞`
- Avoid: `不放大（維持原尺寸）` → `不放大`
- Avoid: `放大模型資料夾（4x-AnimeSharp.pth、RealESRGAN_x2.pth 等）` → `放大模型資料夾`
- Avoid: `尚未選擇 TAESD — 請放入 models/vae_approx/ 或於模型組件指定（未選時改用 proj）` → drop the parenthetical fallback note

Parentheses are allowed only for:
- Shortcuts: `復原 (Ctrl+Z)`
- Exact technical values, identifiers, CLI flags, or model/file names: `引擎資料夾（sd-server.exe）`, `Flash Attention（--diffusion-fa）`, `臉部修復（YOLOv8）`
- Short mode/speed traits: `種子碼（-1 為隨機）`, `TAESD（快速高清）`, `VAE（較慢）`, `VAE 分塊解碼（省顯存）`
- Standalone option markers or syntax examples: `（選填）`, `（內建 / 自動）`, `(eyes:1.2)`
- Established feature names in English: `外繪擴圖（Outpaint）`, `無縫貼圖（Seamless）`, `將草稿作為底圖重繪（Img2Img）`

Apply the same rule to all locales (`en`, `zh-TW`, `ja`) in `src/i18n.ts`.

Use Taiwan Traditional Chinese terminology; avoid mainland terms (e.g. `高清` → `高畫質`, `默認` → `預設`, `質量` → `品質`).

## Workflow

- Before opening a PR, verify with `npx tsc --noEmit`, `npm run build`, and `cargo check --manifest-path src-tauri/Cargo.toml`.
- Do not commit generated files (`src-tauri/gen/schemas/*`), mockups, or `preview.png` unless asked.
