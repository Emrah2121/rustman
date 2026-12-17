import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

interface Props {
  /** `horizontal`: panes side by side. `vertical`: panes stacked. */
  direction: "horizontal" | "vertical";
  /** Size of the first pane in px. */
  size: number;
  onResize: (px: number) => void;
  minFirst?: number;
  minSecond?: number;
  first: ReactNode;
  second: ReactNode;
  className?: string;
  /** Accessible label of the divider. */
  label?: string;
}

const KEY_STEP = 16;

/**
 * Two panes with a draggable divider. Drag uses pointer capture so no global
 * listeners stay attached; children are passed as elements so they do not
 * re-render while dragging.
 */
export function SplitPane({
  direction,
  size,
  onResize,
  minFirst = 120,
  minSecond = 120,
  first,
  second,
  className = "",
  label = "Resize panels",
}: Props) {
  const root = useRef<HTMLDivElement>(null);
  const horizontal = direction === "horizontal";

  const clamp = (px: number) => {
    const rect = root.current?.getBoundingClientRect();
    const total = rect ? (horizontal ? rect.width : rect.height) : Infinity;
    return Math.round(Math.max(minFirst, Math.min(px, total - minSecond)));
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !root.current) return;
    e.preventDefault();
    const handle = e.currentTarget;
    const rect = root.current.getBoundingClientRect();
    handle.setPointerCapture(e.pointerId);
    document.body.style.cursor = horizontal ? "col-resize" : "row-resize";

    const move = (ev: globalThis.PointerEvent) => {
      onResize(clamp(horizontal ? ev.clientX - rect.left : ev.clientY - rect.top));
    };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      document.body.style.cursor = "";
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const back = horizontal ? "ArrowLeft" : "ArrowUp";
    const forward = horizontal ? "ArrowRight" : "ArrowDown";
    if (e.key === back) onResize(clamp(size - KEY_STEP));
    else if (e.key === forward) onResize(clamp(size + KEY_STEP));
    else return;
    e.preventDefault();
  };

  return (
    <div ref={root} className={`flex min-h-0 min-w-0 ${horizontal ? "flex-row" : "flex-col"} ${className}`}>
      <div
        className="min-h-0 min-w-0 overflow-hidden"
        style={{ flex: `0 1 ${size}px`, [horizontal ? "minWidth" : "minHeight"]: minFirst }}
      >
        {first}
      </div>
      <div
        role="separator"
        aria-orientation={horizontal ? "vertical" : "horizontal"}
        aria-label={label}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
        className={`group relative z-10 shrink-0 bg-line ${
          horizontal ? "w-px cursor-col-resize" : "h-px cursor-row-resize"
        }`}
      >
        {/* Wider invisible hit area so the 1px line is easy to grab. */}
        <span
          className={`absolute group-hover:bg-focus/50 ${
            horizontal ? "inset-y-0 -left-[3px] w-[7px]" : "inset-x-0 -top-[3px] h-[7px]"
          }`}
        />
      </div>
      <div className="min-h-0 min-w-0 flex-1 overflow-hidden" style={{ [horizontal ? "minWidth" : "minHeight"]: minSecond }}>
        {second}
      </div>
    </div>
  );
}
