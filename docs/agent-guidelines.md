# Agent Guidelines

## Interaction

- The user may not be at the computer. Never ask them to "look at the window" or check something locally; capture a screenshot or attach the output file and show it in chat.
- When asked to mock UI, show the mockup visually first and wait for the user's choice before implementing.

## UI design

- Keep the UI minimal: let the layout and existing affordances explain themselves.
- Do not add redundant icons (e.g. a pencil next to an input box that already looks editable), counts (layer count, character count), or helper text.
- Only one active/focused section should show selection highlight at a time.

## Workflow

- Before opening a PR, verify with `npx tsc --noEmit`, `npm run build`, and `cargo check --manifest-path src-tauri/Cargo.toml`.
- Do not commit generated files (`src-tauri/gen/schemas/*`), mockups, or `preview.png` unless asked.
