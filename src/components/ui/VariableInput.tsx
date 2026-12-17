import { forwardRef, useCallback, useLayoutEffect, useRef, type InputHTMLAttributes, type MouseEvent } from "react";
import { splitVariables, useVariableResolver } from "../../lib/variables";
import { hoverVariable, leaveVariable } from "../../stores/variablePopover";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value"> & {
  value: string;
  /** Classes for the outer wrapper (layout); `className` styles the text box. */
  wrapperClassName?: string;
};

/**
 * Text input that colours `{{variables}}` and opens the variable popover on
 * hover. A transparent-text input sits under an identical overlay that draws
 * the coloured text; the overlay ignores the pointer, so editing is unchanged.
 */
export const VariableInput = forwardRef<HTMLInputElement, Props>(function VariableInput(
  { value, className = "", wrapperClassName = "", onScroll, onMouseMove, onMouseLeave, ...rest },
  forwarded,
) {
  const input = useRef<HTMLInputElement | null>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const resolve = useVariableResolver();
  const segments = splitVariables(value);
  const colored = segments.some((s) => s.variable);

  const sync = useCallback(() => {
    if (input.current && overlay.current) overlay.current.scrollLeft = input.current.scrollLeft;
  }, []);
  useLayoutEffect(sync);

  const setRef = (el: HTMLInputElement | null) => {
    input.current = el;
    if (typeof forwarded === "function") forwarded(el);
    else if (forwarded) forwarded.current = el;
  };

  const onMove = (e: MouseEvent<HTMLInputElement>) => {
    onMouseMove?.(e);
    if (!overlay.current) return;
    for (const el of overlay.current.querySelectorAll<HTMLElement>("[data-var]")) {
      const r = el.getBoundingClientRect();
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - 4 && e.clientY <= r.bottom + 4) {
        hoverVariable(el.dataset.var!, r);
        return;
      }
    }
    leaveVariable();
  };

  return (
    <div className={`relative min-w-0 ${wrapperClassName}`}>
      <input
        {...rest}
        ref={setRef}
        value={value}
        onScroll={(e) => {
          sync();
          onScroll?.(e);
        }}
        onSelect={sync}
        onKeyUp={sync}
        onMouseMove={colored ? onMove : onMouseMove}
        onMouseLeave={(e) => {
          leaveVariable();
          onMouseLeave?.(e);
        }}
        className={`${className} ${colored ? "text-transparent caret-[var(--text)]" : ""}`}
      />
      {colored && (
        <div
          ref={overlay}
          aria-hidden
          className={`${className} pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre !bg-transparent [&>span]:shrink-0`}
        >
          {segments.map((s, i) => {
            if (!s.variable) return <span key={i}>{s.text}</span>;
            const known = resolve(s.variable) !== null;
            return (
              <span
                key={i}
                data-var={s.variable}
                className={`rounded-[3px] bg-[color-mix(in_srgb,var(--link)_12%,transparent)] text-[var(--link)] ${
                  known ? "" : "underline decoration-[var(--danger)] decoration-wavy underline-offset-[3px]"
                }`}
              >
                {s.text}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
});
