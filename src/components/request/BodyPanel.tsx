import { lazy, Suspense, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { BodyMode, RequestBody } from "../../types/request";
import { beautifyJson } from "../../lib/jsonFormat";
import { KeyValueTable } from "../ui/KeyValueTable";

// CodeMirror is loaded only when a raw body is edited.
const BodyEditor = lazy(() => import("./BodyEditor"));

type Choice = "none" | "form-data" | "form-urlencoded" | "raw";

const CHOICES: { id: Choice; label: string }[] = [
  { id: "none", label: "none" },
  { id: "form-data", label: "form-data" },
  { id: "form-urlencoded", label: "x-www-form-urlencoded" },
  { id: "raw", label: "raw" },
];

function choiceOf(mode: BodyMode): Choice {
  return mode === "json" || mode === "text" ? "raw" : mode;
}

interface Props {
  docId: string;
  body: RequestBody;
  onChange: (body: RequestBody) => void;
}

export function BodyPanel({ docId, body, onChange }: Props) {
  const choice = choiceOf(body.mode);
  const [error, setError] = useState<string | null>(null);

  const select = (c: Choice) => {
    setError(null);
    onChange({ ...body, mode: c === "raw" ? "json" : c });
  };

  const beautify = () => {
    const formatted = beautifyJson(body.raw);
    if (formatted === null) setError("The body is not valid JSON.");
    else {
      setError(null);
      onChange({ ...body, raw: formatted });
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2" role="radiogroup" aria-label="Body type">
        {CHOICES.map((c) => (
          <label key={c.id} className="flex items-center gap-2 text-[13.5px] text-fg">
            <input
              type="radio"
              name={`body-mode-${docId}`}
              value={c.id}
              checked={choice === c.id}
              onChange={() => select(c.id)}
              className="h-4 w-4 accent-[var(--primary)]"
            />
            {c.label}
          </label>
        ))}
        {choice === "raw" && (
          <label className="relative -ml-2 flex items-center" title="Body format">
            <select
              aria-label="Raw body format"
              value={body.mode}
              onChange={(e) => onChange({ ...body, mode: e.target.value as BodyMode })}
              className="h-7 cursor-pointer appearance-none rounded bg-transparent pl-2 pr-6 text-[13.5px] font-medium text-link outline-none hover:bg-surface-2"
            >
              <option value="json">JSON</option>
              <option value="text">Text</option>
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-1 text-link" />
          </label>
        )}
        {body.mode === "json" && (
          <button type="button" onClick={beautify} className="ml-auto text-[13.5px] font-medium text-link hover:underline">
            Beautify
          </button>
        )}
      </div>
      {error && <p className="px-4 pb-1 text-[12.5px] text-danger">{error}</p>}

      {choice === "none" && (
        <p className="px-4 py-8 text-center text-[13px] text-muted">This request does not have a body.</p>
      )}

      {choice === "raw" && (
        <div className="mx-4 mb-3 min-h-0 flex-1 overflow-hidden rounded-md border border-line">
          <Suspense fallback={null}>
            <BodyEditor
              docId={docId}
              value={body.raw}
              language={body.mode === "json" ? "json" : "text"}
              onChange={(raw) => onChange({ ...body, raw })}
            />
          </Suspense>
        </div>
      )}

      {(choice === "form-urlencoded" || choice === "form-data") && (
        <div className="min-h-0 flex-1 overflow-auto px-4 pb-3">
          <KeyValueTable rows={body.form} onChange={(form) => onChange({ ...body, form })} />
        </div>
      )}
    </div>
  );
}
