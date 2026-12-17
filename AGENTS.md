# AGENTS.md

- Never ask the user to check the local screen; show screenshots and outputs in chat.
- For UI mocks, show the visual first and wait for the user's choice before implementing.
- Keep UI minimal: no redundant icons, counts, or helper text; only one active section highlighted at a time.
- UI copy: no parenthetical asides like （立即生效）、（選填）、（留空則自動）、（維持原尺寸）; rewrite or drop them. Parentheses are only for technical values/identifiers/flags or short speed traits (e.g. 種子碼（-1 為隨機）、TAESD（快速高清）、引擎資料夾（sd-server.exe）、--circular). See [docs/agent-guidelines.md](docs/agent-guidelines.md).
- Before a PR, run `npx tsc --noEmit`, `npm run build`, and `cargo check --manifest-path src-tauri/Cargo.toml`.
- Do not commit generated files (`src-tauri/gen/schemas/*`), mockups, or `preview.png` unless asked.

See [docs/agent-guidelines.md](docs/agent-guidelines.md) for details.
