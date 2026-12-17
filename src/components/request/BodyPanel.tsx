import type { BodyMode, RequestBody } from "../../types/request";
import { KeyValueTable } from "../ui/KeyValueTable";

const MODES: { id: BodyMode; label: string }[] = [
  { id: "none", label: "none" },
  { id: "json", label: "JSON" },
  { id: "text", label: "Text" },
  { id: "form-urlencoded", label: "x-www-form-urlencoded" },
  { id: "form-data", label: "form-data" },
];

interface Props {
  body: RequestBody;
  onChange: (body: RequestBody) => void;
}

export function BodyPanel({ body, onChange }: Props) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2" role="radiogroup" aria-label="Body type">
        {MODES.map((m) => (
          <label key={m.id} className="flex cursor-pointer items-center gap-1.5 text-[12px] text-muted has-[:checked]:text-fg">
            <input
              type="radio"
              name="body-mode"
              value={m.id}
              checked={body.mode === m.id}
              onChange={() => onChange({ ...body, mode: m.id })}
              className="accent-[var(--accent)]"
            />
            {m.label}
          </label>
        ))}
      </div>

      {body.mode === "none" && <p className="px-3 py-6 text-center text-[12px] text-muted">This request does not have a body.</p>}

      {(body.mode === "json" || body.mode === "text") && (
        <textarea
          aria-label="Request body"
          value={body.raw}
          spellCheck={false}
          onChange={(e) => onChange({ ...body, raw: e.target.value })}
          placeholder={body.mode === "json" ? '{\n  "name": "value"\n}' : "Plain text body"}
          className="mx-3 mb-3 min-h-0 flex-1 resize-none rounded border border-line bg-surface p-2 font-mono text-[12.5px] leading-relaxed outline-none placeholder:text-faint focus:border-focus"
        />
      )}

      {(body.mode === "form-urlencoded" || body.mode === "form-data") && (
        <div className="min-h-0 flex-1 overflow-auto px-3 pb-3">
          <KeyValueTable rows={body.form} onChange={(form) => onChange({ ...body, form })} />
        </div>
      )}
    </div>
  );
}
