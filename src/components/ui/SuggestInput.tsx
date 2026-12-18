import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import { VariableInput } from "./VariableInput";

type Props = Omit<ComponentProps<typeof VariableInput>, "value" | "onChange"> & {
  value: string;
  onValueChange: (value: string) => void;
  /** Options for the current text; called while typing. */
  suggest: (query: string) => string[];
  /** Shows a dropdown arrow, like a select. */
  showArrow?: boolean;
};

/**
 * A variable-aware input with a dropdown of suggestions under it (header names,
 * their usual values). Free text is always allowed; the list only helps.
 */
export function SuggestInput({ value, onValueChange, suggest, showArrow, onFocus, onBlur, onKeyDown, wrapperClassName = "", ...rest }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(-1);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const items = open ? suggest(value) : [];
  const visible = open && items.length > 0 && rect !== null;

  useEffect(() => setIndex(-1), [value, open]);

  // Follow the input while the editor scrolls or the window resizes.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => input.current && setRect(input.current.getBoundingClientRect());
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-index="${index}"]`)?.scrollIntoView({ block: "nearest" });
  }, [index]);

  const pick = (option: string) => {
    onValueChange(option);
    setOpen(false);
    // Put the caret at the end, e.g. after "Bearer ".
    requestAnimationFrame(() => {
      const el = input.current;
      if (el) el.setSelectionRange(el.value.length, el.value.length);
    });
  };

  const below = rect ? window.innerHeight - rect.bottom > 220 || rect.top < 220 : true;

  return (
    <div className={`relative flex min-w-0 items-center ${wrapperClassName}`}>
      <VariableInput
        {...rest}
        ref={input}
        wrapperClassName="flex-1"
        value={value}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={visible}
        onChange={(e) => {
          onValueChange(e.target.value);
          setOpen(true);
        }}
        onFocus={(e) => {
          setOpen(true);
          onFocus?.(e);
        }}
        onClick={() => setOpen(true)}
        onBlur={(e) => {
          setOpen(false);
          onBlur?.(e);
        }}
        onKeyDown={(e) => {
          if (visible) {
            if (e.key === "ArrowDown") setIndex((i) => (i + 1) % items.length);
            else if (e.key === "ArrowUp") setIndex((i) => (i <= 0 ? items.length - 1 : i - 1));
            else if ((e.key === "Enter" || e.key === "Tab") && index >= 0) pick(items[index]);
            else if (e.key === "Escape") setOpen(false);
            else return onKeyDown?.(e);
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          if (e.key === "ArrowDown" && !open) {
            setOpen(true);
            e.preventDefault();
            return;
          }
          onKeyDown?.(e);
        }}
      />
      {showArrow && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Show suggestions"
          onMouseDown={(e) => {
            e.preventDefault();
            input.current?.focus();
            setOpen((o) => !o);
          }}
          className="mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-faint hover:bg-surface-3 hover:text-muted"
        >
          <ChevronDown size={14} />
        </button>
      )}
      {visible &&
        createPortal(
          <div
            ref={list}
            role="listbox"
            // Keep focus in the input while clicking an option.
            onMouseDown={(e) => e.preventDefault()}
            style={{
              position: "fixed",
              left: rect.left,
              width: Math.max(rect.width, 220),
              ...(below ? { top: rect.bottom + 2 } : { bottom: window.innerHeight - rect.top + 2 }),
            }}
            className="z-50 max-h-[220px] overflow-y-auto rounded-md border border-line bg-surface py-1 text-[13px] shadow-lg"
          >
            {items.map((option, i) => (
              <div
                key={option}
                data-index={i}
                role="option"
                aria-selected={i === index}
                onMouseMove={() => i !== index && setIndex(i)}
                onClick={() => pick(option)}
                className={`cursor-pointer truncate px-3 py-1.5 ${i === index ? "bg-surface-2" : ""}`}
              >
                {option}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
