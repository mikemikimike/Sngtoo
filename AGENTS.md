# AGENTS.md

- Never ask the user to check the local screen; show screenshots and outputs in chat.
- For UI mocks, show the visual first and wait for the user's choice before implementing.
- Keep UI minimal: no redundant icons, counts, or helper text; only one active section highlighted at a time.
- Before a PR, run `npx tsc --noEmit`, `npm run build`, and `cargo check --manifest-path src-tauri/Cargo.toml`.
- Do not commit generated files (`src-tauri/gen/schemas/*`), mockups, or `preview.png` unless asked.

See [docs/agent-guidelines.md](docs/agent-guidelines.md) for details.
