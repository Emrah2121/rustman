import { useState } from "react";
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

describe("KeyValueTable typing", () => {
  it("keeps typing in the same row instead of creating a row per letter", async () => {
    const { useState } = await import("react");
    let latest: KeyValue[] = [];
    function Harness() {
      const [rows, setRows] = useState<KeyValue[]>([]);
      latest = rows;
      return <KeyValueTable rows={rows} onChange={setRows} />;
    }
    render(<Harness />);
    const input = screen.getAllByPlaceholderText("Key")[0] as HTMLInputElement;
    input.focus();
    fireEvent.change(input, { target: { value: "p" } });
    // The same element is now the real row and still focused.
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: "pa" } });
    fireEvent.change(input, { target: { value: "page" } });
    expect(latest.map((r) => r.key)).toEqual(["page"]);
    // A fresh blank row is shown below.
    expect(screen.getAllByPlaceholderText("Key")).toHaveLength(2);
  });
});

describe("KeyValueTable header suggestions", () => {
  it("suggests header names, then values for the chosen header", () => {
    let latest: KeyValue[] = [];
    function Stateful() {
      const [rows, setRows] = useState<KeyValue[]>([]);
      latest = rows;
      return <KeyValueTable rows={rows} onChange={setRows} headerSuggestions />;
    }
    render(<Stateful />);
    const key = screen.getAllByPlaceholderText("Key")[0];
    fireEvent.focus(key);
    fireEvent.change(key, { target: { value: "cont" } });
    fireEvent.click(screen.getByRole("option", { name: "Content-Type" }));
    expect(latest[0].key).toBe("Content-Type");

    fireEvent.focus(screen.getAllByPlaceholderText("Value")[0]);
    fireEvent.click(screen.getByRole("option", { name: "application/json" }));
    expect(latest[0]).toMatchObject({ key: "Content-Type", value: "application/json" });
  });
});

describe("KeyValueTable form-data", () => {
  it("lets the blank row switch to a file row", () => {
    const onChange = vi.fn();
    render(<KeyValueTable rows={[]} onChange={onChange} allowFiles />);
    fireEvent.change(screen.getByLabelText("Value type"), { target: { value: "file" } });
    const rows: KeyValue[] = onChange.mock.calls[0][0];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ key: "", value: "", type: "file", enabled: true });
  });
});
