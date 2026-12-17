export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 2 : 1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)} s`;
}

/** Tailwind-friendly colour variable for a status code class. */
export function statusColor(status: number): string {
  if (status >= 500) return "var(--m-delete)";
  if (status >= 400) return "var(--m-post)";
  if (status >= 300) return "var(--m-put)";
  if (status >= 200) return "var(--m-get)";
  return "var(--m-other)";
}
