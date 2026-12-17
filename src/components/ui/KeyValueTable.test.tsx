import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { KeyValueTable } from "./KeyValueTable";
import type { KeyValue } from "../../types/request";

afterEach(cleanup);

describe("KeyValueTable", () => {
  it("appends a row when typing into the blank row", () => {
    const onChange = vi.fn();
    render(<KeyValueTable rows={[]} onChange={onChange} />);
    fireEvent.change(screen.getByPlaceholderText("Key"), { target: { value: "Accept" } });
    expect(onChange).toHaveBeenCalledTimes(1);
    const rows: KeyValue[] = onChange.mock.calls[0][0];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ key: "Accept", value: "", enabled: true });
  });

  it("edits, disables and removes existing rows", () => {
    const row: KeyValue = { id: "r1", key: "Accept", value: "*/*", enabled: true };
    const onChange = vi.fn();
    render(<KeyValueTable rows={[row]} onChange={onChange} />);

    fireEvent.change(screen.getByDisplayValue("*/*"), { target: { value: "application/json" } });
    expect(onChange).toHaveBeenLastCalledWith([{ ...row, value: "application/json" }]);

    fireEvent.click(screen.getByLabelText("Enabled"));
    expect(onChange).toHaveBeenLastCalledWith([{ ...row, enabled: false }]);

    fireEvent.click(screen.getByLabelText("Remove row"));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });
});
