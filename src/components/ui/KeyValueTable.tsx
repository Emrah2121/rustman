import { memo, useCallback, useState } from "react";
import { ChevronDown, FileUp, Trash2 } from "lucide-react";
import type { KeyValue } from "../../types/request";
import { newId } from "../../lib/id";
import { ipc, isTauri } from "../../lib/ipc";
import { showError } from "../../stores/dialogs";
import { VariableInput } from "./VariableInput";
import { SuggestInput } from "./SuggestInput";
import { hasValueSuggestions, headerNameSuggestions, headerValueSuggestions } from "../../lib/headerSuggestions";

interface Props {
  rows: KeyValue[];
  onChange: (rows: KeyValue[]) => void;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
  /** Lets rows switch between text and file values (multipart form-data). */
  allowFiles?: boolean;
  /** Suggests common header names for keys, and their usual values. */
  headerSuggestions?: boolean;
}

/** Last path component, for showing a picked file. */
export function fileName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).pop() ?? path;
}

/** Opens the system file picker; resolves to the chosen path or null. */
export async function chooseFile(): Promise<string | null> {
  if (!isTauri()) {
    void showError("Files unavailable", "Files can only be chosen in the Rustman desktop app.");
    return null;
  }
  try {
    return await ipc.pickFile();
  } catch (e) {
    void showError("Could not open the file picker", e);
    return null;
  }
}

/**
 * Editable key/value grid. A trailing blank row is always shown; typing into
 * it appends a real row, so users never need an "add" button.
 */
export function KeyValueTable({
  rows,
  onChange,
  keyPlaceholder = "Key",
  valuePlaceholder = "Value",
  allowFiles = false,
  headerSuggestions = false,
}: Props) {
  // The blank row is keyed with the id its real row will get. When the user
  // types into it, the new row takes over the same DOM element, so focus and
  // the caret stay put and a fresh blank row appears below.
  const [ghostId, setGhostId] = useState(newId);

  const updateRow = useCallback(
    (id: string, patch: Partial<KeyValue>) => {
      if (id === ghostId) {
        onChange([...rows, { id: ghostId, key: "", value: "", enabled: true, ...patch }]);
        setGhostId(newId());
      } else {
        onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
      }
    },
    [rows, onChange, ghostId],
  );

  const removeRow = useCallback((id: string) => onChange(rows.filter((r) => r.id !== id)), [rows, onChange]);

  return (
    <table className="w-full table-fixed border-collapse text-[13px]">
      <colgroup>
        <col className="w-8" />
        <col />
        <col />
        <col className="w-8" />
      </colgroup>
      <thead>
        <tr className="text-left text-[12.5px] text-muted">
          <th className="border border-line font-medium" />
          <th className="border border-line px-2.5 py-1.5 font-semibold">Key</th>
          <th className="border border-line px-2.5 py-1.5 font-semibold">Value</th>
          <th className="border border-line" />
        </tr>
      </thead>
      <tbody>
        {[...rows, { id: ghostId, key: "", value: "", enabled: true }].map((row) => (
          <Row
            key={row.id}
            row={row}
            ghost={row.id === ghostId}
            onUpdate={updateRow}
            onRemove={removeRow}
            keyPlaceholder={keyPlaceholder}
            valuePlaceholder={valuePlaceholder}
            allowFiles={allowFiles}
            headerSuggestions={headerSuggestions}
          />
        ))}
      </tbody>
    </table>
  );
}

interface RowProps {
  row: KeyValue;
  ghost?: boolean;
  onUpdate: (id: string, patch: Partial<KeyValue>) => void;
  onRemove: (id: string) => void;
  keyPlaceholder: string;
  valuePlaceholder: string;
  allowFiles: boolean;
  headerSuggestions: boolean;
}

const Row = memo(function Row({
  row,
  ghost,
  onUpdate,
  onRemove,
  keyPlaceholder,
  valuePlaceholder,
  allowFiles,
  headerSuggestions,
}: RowProps) {
  const isFile = allowFiles && row.type === "file";
  const pick = async () => {
    const path = await chooseFile();
    if (path) onUpdate(row.id, { value: path, type: "file" });
  };
  const cell = "w-full bg-transparent px-2.5 py-2 outline-none placeholder:text-faint focus:bg-surface-2";
  return (
    <tr className={`group ${!ghost && !row.enabled ? "text-faint" : ""}`}>
      <td className="border border-line text-center">
        {!ghost && (
          <input
            type="checkbox"
            aria-label="Enabled"
            checked={row.enabled}
            onChange={(e) => onUpdate(row.id, { enabled: e.target.checked })}
            className="accent-[var(--accent)]"
          />
        )}
      </td>
      <td className="border border-line p-0">
        <div className="flex items-center">
          {headerSuggestions ? (
            <SuggestInput
              wrapperClassName="flex-1"
              className={`${cell} text-[13.5px]`}
              value={row.key}
              placeholder={keyPlaceholder}
              spellCheck={false}
              onValueChange={(key) => onUpdate(row.id, { key })}
              suggest={headerNameSuggestions}
            />
          ) : (
            <VariableInput
              wrapperClassName="flex-1"
              className={`${cell} text-[13.5px]`}
              value={row.key}
              placeholder={keyPlaceholder}
              spellCheck={false}
              onChange={(e) => onUpdate(row.id, { key: e.target.value })}
            />
          )}
          {allowFiles && (
            <span className="relative mr-1 shrink-0">
              <select
                aria-label="Value type"
                value={isFile ? "file" : "text"}
                onChange={(e) =>
                  onUpdate(row.id, e.target.value === "file" ? { type: "file", value: "" } : { type: "text", value: "" })
                }
                className="h-7 w-[62px] cursor-pointer appearance-none rounded bg-transparent pl-2 pr-5 text-[12.5px] text-muted outline-none hover:bg-surface-3 focus-visible:bg-surface-3"
              >
                <option value="text">Text</option>
                <option value="file">File</option>
              </select>
              <ChevronDown size={13} className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-faint" />
            </span>
          )}
        </div>
      </td>
      <td className="border border-line p-0">
        {isFile ? (
          <button
            type="button"
            onClick={() => void pick()}
            title={row.value || "Select a file"}
            className="flex w-full items-center gap-2 px-2.5 py-2 text-left text-[13.5px] hover:bg-surface-2"
          >
            <FileUp size={14} className="shrink-0 text-muted" />
            <span className={`min-w-0 truncate ${row.value ? "" : "text-link"}`}>
              {row.value ? fileName(row.value) : "Select file"}
            </span>
          </button>
        ) : headerSuggestions ? (
          <SuggestInput
            className={`${cell} text-[13.5px]`}
            value={row.value}
            placeholder={valuePlaceholder}
            spellCheck={false}
            onValueChange={(value) => onUpdate(row.id, { value })}
            suggest={(q) => headerValueSuggestions(row.key, q)}
            showArrow={hasValueSuggestions(row.key)}
          />
        ) : (
          <VariableInput
            className={`${cell} text-[13.5px]`}
            value={row.value}
            placeholder={valuePlaceholder}
            spellCheck={false}
            onChange={(e) => onUpdate(row.id, { value: e.target.value })}
          />
        )}
      </td>
      <td className="border border-line text-center">
        {!ghost && (
          <button
            type="button"
            aria-label="Remove row"
            title="Remove row"
            onClick={() => onRemove(row.id)}
            className="inline-flex h-6 w-6 items-center justify-center rounded text-faint opacity-0 hover:text-danger group-hover:opacity-100 focus:opacity-100"
          >
            <Trash2 size={13} />
          </button>
        )}
      </td>
    </tr>
  );
});
