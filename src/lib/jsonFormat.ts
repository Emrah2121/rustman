/**
 * Re-indents JSON text without parsing values, so numbers keep their exact
 * digits (JSON.parse would round large integers). Returns null for invalid JSON.
 */
export function beautifyJson(text: string, indent = 2): string | null {
  if (!text.trim()) return null;
  try {
    JSON.parse(text);
  } catch {
    return null;
  }
  const pad = (level: number) => "\n" + " ".repeat(level * indent);
  let out = "";
  let level = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      // Copy the whole string literal, including escapes.
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j;
    } else if (c === "{" || c === "[") {
      // Keep empty containers on one line.
      let j = i + 1;
      while (j < text.length && /\s/.test(text[j])) j++;
      const close = c === "{" ? "}" : "]";
      if (text[j] === close) {
        out += c + close;
        i = j;
      } else {
        level++;
        out += c + pad(level);
      }
    } else if (c === "}" || c === "]") {
      level--;
      out += pad(level) + c;
    } else if (c === ",") {
      out += "," + pad(level);
    } else if (c === ":") {
      out += ": ";
    } else if (!/\s/.test(c)) {
      out += c;
    }
  }
  return out;
}
