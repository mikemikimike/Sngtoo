/**
 * Strips prompt comments before sending to the engine or saving into image
 * metadata. Matches `strip_prompt_comments` in `src-tauri/src/pipeline.rs`.
 *
 * Supported syntax:
 * - `/* ... *\/` inline or multi-line block comments (unclosed strips to EOF)
 * - `// ...` line comments (preserves `://` such as URLs)
 * - `# ...` full-line comments (leading optional whitespace)
 */
export function stripPromptComments(raw: string): string {
  // 1. Strip /* ... */ block comments while keeping newlines for line splitting.
  let noBlock = "";
  let i = 0;
  while (i < raw.length) {
    if (raw[i] === "/" && raw[i + 1] === "*") {
      i += 2;
      while (i + 1 < raw.length && !(raw[i] === "*" && raw[i + 1] === "/")) {
        if (raw[i] === "\n") noBlock += "\n";
        i += 1;
      }
      if (i + 1 < raw.length) {
        i += 2;
      } else {
        break;
      }
    } else {
      noBlock += raw[i];
      i += 1;
    }
  }

  // 2. Strip // line comments (not ://) and full-line # comments.
  const lines: string[] = [];
  for (const line of noBlock.split(/\r?\n/)) {
    if (line.trimStart().startsWith("#")) continue;
    let cut = line.length;
    for (let j = 0; j + 1 < line.length; j += 1) {
      if (line[j] === "/" && line[j + 1] === "/") {
        const isUrl = j > 0 && line[j - 1] === ":";
        if (!isUrl) {
          cut = j;
          break;
        }
      }
    }
    const cleaned = line.slice(0, cut).trim();
    if (cleaned.length > 0) lines.push(cleaned);
  }

  // 3. Collapse accidental duplicate commas left by inline /* ... */ removals.
  const joined = lines.join("\n");
  let out = "";
  let prevComma = false;
  for (const ch of joined) {
    if (ch === ",") {
      if (prevComma) continue;
      prevComma = true;
      out += ",";
    } else if (ch === " " || ch === "\t") {
      out += ch;
    } else {
      prevComma = false;
      out += ch;
    }
  }
  return out.trim();
}

/**
 * Toggles `// ` line comments on the current line or selected lines inside a
 * textarea (used for Ctrl+/ shortcut).
 */
export function toggleLineComments(
  value: string,
  selStart: number,
  selEnd: number
): { value: string; selStart: number; selEnd: number } {
  const lineStart = value.lastIndexOf("\n", Math.max(0, selStart - 1)) + 1;
  const endLookup =
    selEnd > selStart && value[selEnd - 1] === "\n" ? selEnd - 1 : selEnd;
  const nextNl = value.indexOf("\n", endLookup);
  const lineEnd = nextNl === -1 ? value.length : nextNl;

  const block = value.slice(lineStart, lineEnd);
  const lines = block.split("\n");
  const nonEmpty = lines.filter((l) => l.trim().length > 0);
  const allCommented =
    nonEmpty.length > 0 && nonEmpty.every((l) => l.trimStart().startsWith("//"));

  const updated = lines.map((line) => {
    if (allCommented) {
      return line.replace(/^(\s*)\/\/\s?/, "$1");
    }
    return line.trim().length === 0 ? line : `// ${line}`;
  });

  const replacement = updated.join("\n");
  const nextValue = value.slice(0, lineStart) + replacement + value.slice(lineEnd);
  const deltaFirst = updated[0].length - lines[0].length;
  const deltaTotal = replacement.length - block.length;
  const nextStart =
    selStart === lineStart ? lineStart : Math.max(lineStart, selStart + deltaFirst);
  const nextEnd = Math.max(nextStart, selEnd + deltaTotal);

  return { value: nextValue, selStart: nextStart, selEnd: nextEnd };
}
