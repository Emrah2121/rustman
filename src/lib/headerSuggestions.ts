/** Common request headers and typical values, for the Headers table's suggestions. */
const HEADERS: Record<string, string[]> = {
  Accept: ["application/json", "*/*", "text/plain", "text/html", "application/xml", "application/octet-stream"],
  "Accept-Charset": ["utf-8", "iso-8859-1"],
  "Accept-Encoding": ["gzip, deflate, br", "gzip", "deflate", "br", "identity"],
  "Accept-Language": ["en-US,en;q=0.9", "en", "az", "tr", "ru"],
  "Access-Control-Request-Headers": ["Content-Type", "Authorization"],
  "Access-Control-Request-Method": ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  Authorization: ["Bearer ", "Basic "],
  "Cache-Control": ["no-cache", "no-store", "max-age=0", "must-revalidate"],
  Connection: ["keep-alive", "close"],
  "Content-Disposition": ['attachment; filename=""', "inline"],
  "Content-Encoding": ["gzip", "deflate", "br"],
  "Content-Language": ["en-US", "az"],
  "Content-Length": [],
  "Content-Type": [
    "application/json",
    "application/x-www-form-urlencoded",
    "multipart/form-data",
    "text/plain",
    "text/html",
    "application/xml",
    "text/xml",
    "application/javascript",
    "application/octet-stream",
    "application/graphql",
  ],
  Cookie: [],
  Date: [],
  DNT: ["1", "0"],
  Expect: ["100-continue"],
  Forwarded: [],
  From: [],
  Host: [],
  "If-Match": [],
  "If-Modified-Since": [],
  "If-None-Match": [],
  "If-Range": [],
  "If-Unmodified-Since": [],
  "Max-Forwards": [],
  Origin: [],
  Pragma: ["no-cache"],
  Prefer: ["return=representation", "return=minimal", "respond-async"],
  "Proxy-Authorization": ["Basic ", "Bearer "],
  Range: ["bytes=0-"],
  Referer: [],
  TE: ["trailers", "gzip"],
  "Upgrade-Insecure-Requests": ["1"],
  "User-Agent": ["Rustman"],
  Via: [],
  "X-API-Key": [],
  "X-Correlation-ID": ["{{$guid}}"],
  "X-Forwarded-For": [],
  "X-Forwarded-Host": [],
  "X-Forwarded-Proto": ["https", "http"],
  "X-HTTP-Method-Override": ["PUT", "PATCH", "DELETE"],
  "X-Request-ID": ["{{$guid}}"],
  "X-Requested-With": ["XMLHttpRequest"],
};

export const HEADER_NAMES = Object.keys(HEADERS);

/** Case-insensitive: prefix matches first, then matches anywhere. Hides an exact match. */
export function filterSuggestions(options: string[], query: string): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return options;
  const starts: string[] = [];
  const contains: string[] = [];
  for (const o of options) {
    const l = o.toLowerCase();
    if (l === q) return [];
    if (l.startsWith(q)) starts.push(o);
    else if (l.includes(q)) contains.push(o);
  }
  return [...starts, ...contains];
}

export function headerNameSuggestions(query: string): string[] {
  return filterSuggestions(HEADER_NAMES, query);
}

export function headerValueSuggestions(header: string, query: string): string[] {
  const name = HEADER_NAMES.find((h) => h.toLowerCase() === header.trim().toLowerCase());
  return name ? filterSuggestions(HEADERS[name], query) : [];
}

/** Whether a header has known values (the value cell then shows a dropdown arrow). */
export function hasValueSuggestions(header: string): boolean {
  return headerValueSuggestions(header, "").length > 0;
}
