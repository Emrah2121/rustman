import { useRef, useState, type DragEvent } from "react";
import { CircleAlert, CircleCheck, FileDown, LoaderCircle, TriangleAlert, X } from "lucide-react";
import { MAX_IMPORT_BYTES, parseImport } from "../../lib/importers";
import { applyImport, type ImportOutcome } from "../../lib/importers/apply";
import { Button } from "../ui/Button";
import { IconButton } from "../ui/IconButton";

/** Files picked from a folder are filtered to formats we can read. */
const IMPORTABLE = /\.(json|ya?ml|txt|sh|curl)$/i;
const MAX_FILES = 200;

type Entry = ({ ok: true } & ImportOutcome) | { ok: false; title: string; error: string };

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String(e.message) : String(e);
}

/** Import dialog body: paste, drop, or pick files / folders. */
export default function ImportPanel({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [results, setResults] = useState<Entry[]>([]);
  const filesRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);

  const importText = async (source: string, content: string): Promise<Entry> => {
    try {
      const outcome = await applyImport(await parseImport(content));
      return { ok: true, ...outcome };
    } catch (e) {
      return { ok: false, title: source, error: errorText(e) };
    }
  };

  const run = async (jobs: (() => Promise<Entry>)[]) => {
    setBusy(true);
    const out: Entry[] = [];
    for (const job of jobs) out.push(await job());
    setResults((r) => [...out, ...r]);
    setBusy(false);
    // A single cURL import goes straight to its tab.
    if (out.length === 1 && out[0].ok && out[0].title === "cURL command") onClose();
  };

  const importPasted = (value: string) => {
    if (!value.trim() || busy) return;
    void run([() => importText("Pasted text", value)]).then(() => setText(""));
  };

  const importFiles = (list: FileList | File[], fromFolder = false) => {
    let files = [...list];
    if (fromFolder) files = files.filter((f) => IMPORTABLE.test(f.name));
    if (files.length === 0) {
      setResults((r) => [{ ok: false, title: "Folder", error: "No .json or .yaml files were found." }, ...r]);
      return;
    }
    if (files.length > MAX_FILES) {
      setResults((r) => [{ ok: false, title: "Files", error: `Choose at most ${MAX_FILES} files at once.` }, ...r]);
      return;
    }
    void run(
      files.map((file) => async (): Promise<Entry> => {
        const name = file.webkitRelativePath || file.name;
        if (file.size > MAX_IMPORT_BYTES) return { ok: false, title: name, error: "The file is larger than 50 MB." };
        const entry = await importText(name, await file.text());
        return entry.ok ? { ...entry, detail: `${entry.detail} · ${name}` } : entry;
      }),
    );
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (e.dataTransfer.files.length) importFiles(e.dataTransfer.files);
    else {
      const dropped = e.dataTransfer.getData("text/plain");
      if (dropped) importPasted(dropped);
    }
  };

  return (
    <div
      className="flex max-h-[85vh] flex-col"
      onDragOver={(e) => {
        if (![...e.dataTransfer.types].some((t) => t === "Files" || t === "text/plain")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setOver(false);
      }}
      onDrop={onDrop}
    >
      <div className="flex shrink-0 items-center justify-between px-5 pt-4 pb-3">
        <h2 className="text-[15px] font-semibold">Import</h2>
        <IconButton label="Close" onClick={onClose} className="h-8 w-8">
          <X size={18} />
        </IconButton>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-auto px-5 pb-5">
        <textarea
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData("text");
            if (pasted.trim()) {
              e.preventDefault();
              setText(pasted);
              importPasted(pasted);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              importPasted(text);
            }
          }}
          spellCheck={false}
          aria-label="Data to import"
          placeholder="Paste a cURL command, an OpenAPI / Swagger spec, or a Postman collection or environment"
          className="block h-40 w-full resize-none rounded-md border border-line bg-surface px-3 py-2.5 font-mono text-[13px] leading-relaxed outline-none placeholder:font-sans placeholder:text-[14px] placeholder:text-faint focus:border-focus"
        />
        {text.trim() && !busy && (
          <div className="flex justify-end">
            <Button variant="primary" onClick={() => importPasted(text)} title="Import (Ctrl+Enter)">
              Import
            </Button>
          </div>
        )}

        <div
          className={`flex min-h-56 flex-col items-center justify-center rounded-md border border-dashed px-4 py-10 text-center transition-colors ${
            over ? "border-focus bg-surface-2" : "border-line-strong"
          }`}
        >
          {busy ? (
            <p className="flex items-center gap-2 text-[14px] text-muted">
              <LoaderCircle size={18} className="animate-spin" /> Importing…
            </p>
          ) : (
            <div className="flex items-start gap-3">
              <FileDown size={20} className="mt-0.5 text-muted" />
              <div className="text-left">
                <p className="text-[15px] font-semibold">Drop anywhere to import</p>
                <p className="text-[14px] text-muted">
                  Or select{" "}
                  <button type="button" onClick={() => filesRef.current?.click()} className="text-link hover:underline">
                    files
                  </button>{" "}
                  or{" "}
                  <button type="button" onClick={() => folderRef.current?.click()} className="text-link hover:underline">
                    folders
                  </button>
                </p>
              </div>
            </div>
          )}
          <input
            ref={filesRef}
            type="file"
            multiple
            accept=".json,.yaml,.yml,.txt,application/json"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) importFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <input
            ref={folderRef}
            type="file"
            // Chromium-based webviews accept directory selection with this attribute.
            {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
            className="hidden"
            onChange={(e) => {
              if (e.target.files) importFiles(e.target.files, true);
              e.target.value = "";
            }}
          />
        </div>

        <p className="text-[12.5px] text-muted">
          Supported: cURL · Postman Collection v2.0 / v2.1 · Postman environment · OpenAPI 3 · Swagger 2 (JSON or YAML).
          Scripts in imported files are never run.
        </p>

        {results.length > 0 && (
          <ul className="space-y-2" aria-label="Import results">
            {results.map((r, i) => (
              <li key={i} className="rounded-md border border-line px-3 py-2 text-[13px]">
                <div className="flex items-start gap-2">
                  {r.ok ? (
                    <CircleCheck size={16} className="mt-0.5 shrink-0 text-[var(--m-get)]" />
                  ) : (
                    <CircleAlert size={16} className="mt-0.5 shrink-0 text-danger" />
                  )}
                  <div className="min-w-0">
                    <p className="font-medium break-words">{r.title}</p>
                    <p className="text-muted break-words">{r.ok ? r.detail : r.error}</p>
                    {r.ok &&
                      r.warnings.map((w, j) => (
                        <p key={j} className="mt-1 flex items-start gap-1.5 text-[12.5px] text-muted">
                          <TriangleAlert size={13} className="mt-0.5 shrink-0 text-[var(--m-post)]" />
                          {w}
                        </p>
                      ))}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
