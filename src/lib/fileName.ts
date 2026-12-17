const EXTENSIONS: [RegExp, string][] = [
  [/json/, "json"],
  [/html/, "html"],
  [/xml/, "xml"],
  [/csv/, "csv"],
  [/javascript/, "js"],
  [/yaml/, "yaml"],
  [/^text\//, "txt"],
  [/pdf/, "pdf"],
  [/zip/, "zip"],
  [/png/, "png"],
  [/jpe?g/, "jpg"],
  [/gif/, "gif"],
  [/webp/, "webp"],
  [/svg/, "svg"],
];

/** Suggests a file name for a response: the URL's last path segment, with an
 * extension from the content type when it has none. */
export function suggestFileName(url: string, contentType: string | null): string {
  let base = "response";
  try {
    const last = new URL(url).pathname.split("/").filter(Boolean).pop();
    if (last) base = decodeURIComponent(last);
  } catch {
    /* keep the default */
  }
  base = base.replace(/[^\w.\- ]+/g, "_").replace(/^[. ]+|[. ]+$/g, "").slice(0, 100) || "response";
  if (/\.[a-z0-9]{1,6}$/i.test(base)) return base;
  const mime = (contentType ?? "").split(";")[0].trim().toLowerCase();
  const ext = EXTENSIONS.find(([re]) => re.test(mime))?.[1];
  return ext ? `${base}.${ext}` : base;
}
