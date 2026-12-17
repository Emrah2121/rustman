import { memo, useCallback } from "react";
import { Trash2 } from "lucide-react";
import type { KeyValue } from "../../types/request";
import { emptyKeyValue } from "../../lib/request";

interface Props {
  rows: KeyValue[];
  onChange: (rows: KeyValue[]) => void;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
}

/**
 * Editable key/value grid. A trailing blank row is always shown; typing into
 * it appends a real row, so users never need an "add" button.
 */
export function KeyValueTable({ rows, onChange, keyPlaceholder = "Key", valuePlaceholder = "Value" }: Props) {
  const updateRow = useCallback(
    (id: string, patch: Partial<KeyValue>) => {
      if (id === GHOST_ID) {
        onChange([...rows, { ...emptyKeyValue(), ...patch }]);
      } else {
        onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
      }
    },
    [rows, onChange],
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
        <tr className="text-left text-[11px] uppercase tracking-wide text-faint">
          <th className="border border-line font-medium" />
          <th className="border border-line px-2 py-1 font-medium">Key</th>
          <th className="border border-line px-2 py-1 font-medium">Value</th>
          <th className="border border-line" />
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <Row key={row.id} row={row} onUpdate={updateRow} onRemove={removeRow} keyPlaceholder={keyPlaceholder} valuePlaceholder={valuePlaceholder} />
        ))}
        <Row
          row={GHOST_ROW}
          ghost
          onUpdate={updateRow}
          onRemove={removeRow}
          keyPlaceholder={keyPlaceholder}
          valuePlaceholder={valuePlaceholder}
        />
      </tbody>
    </table>
  );
}

const GHOST_ID = "__ghost__";
const GHOST_ROW: KeyValue = { id: GHOST_ID, key: "", value: "", enabled: true };

interface RowProps {
  row: KeyValue;
  ghost?: boolean;
  onUpdate: (id: string, patch: Partial<KeyValue>) => void;
  onRemove: (id: string) => void;
  keyPlaceholder: string;
  valuePlaceholder: string;
}

const Row = memo(function Row({ row, ghost, onUpdate, onRemove, keyPlaceholder, valuePlaceholder }: RowProps) {
  const cell = "w-full bg-transparent px-2 py-1.5 outline-none placeholder:text-faint focus:bg-surface-2";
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
        <input
          className={`${cell} font-mono text-[12px]`}
          value={row.key}
          placeholder={keyPlaceholder}
          spellCheck={false}
          onChange={(e) => onUpdate(row.id, { key: e.target.value })}
        />
      </td>
      <td className="border border-line p-0">
        <input
          className={`${cell} font-mono text-[12px]`}
          value={row.value}
          placeholder={valuePlaceholder}
          spellCheck={false}
          onChange={(e) => onUpdate(row.id, { value: e.target.value })}
        />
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
