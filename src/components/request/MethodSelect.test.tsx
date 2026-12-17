import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MethodSelect } from "./MethodSelect";
import { HTTP_METHODS } from "../../types/request";

afterEach(cleanup);

describe("MethodSelect", () => {
  it("offers every supported HTTP method", () => {
    render(<MethodSelect value="GET" onChange={() => {}} />);
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual([...HTTP_METHODS]);
  });

  it("reports the selected method and colours itself by method", () => {
    const onChange = vi.fn();
    render(<MethodSelect value="DELETE" onChange={onChange} />);
    const select = screen.getByLabelText("HTTP method");
    expect(select.className).toContain("method-DELETE");
    fireEvent.change(select, { target: { value: "PATCH" } });
    expect(onChange).toHaveBeenCalledWith("PATCH");
  });
});

describe("MethodSelect options", () => {
  it("colours each option by its method", () => {
    render(<MethodSelect value="GET" onChange={() => {}} />);
    for (const option of screen.getAllByRole("option")) {
      expect(option.className).toContain(`method-${option.textContent}`);
    }
  });
});
