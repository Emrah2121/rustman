import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useContextMenu } from "../../stores/contextMenu";

/** Single app-wide context menu, positioned to stay inside the window. */
export function ContextMenu() {
  const menu = useContextMenu((s) => s.menu);
  const hide = useContextMenu((s) => s.hide);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });

  useLayoutEffect(() => {
    if (!menu || !ref.current) return;
    const { width, height } = ref.current.getBoundingClientRect();
    setPos({
      x: Math.min(menu.x, window.innerWidth - width - 4),
      y: Math.min(menu.y, window.innerHeight - height - 4),
    });
    ref.current.querySelector("button")?.focus();
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => {
      if (e instanceof MouseEvent && ref.current?.contains(e.target as Node)) return;
      hide();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && hide();
    window.addEventListener("mousedown", close, true);
    window.addEventListener("blur", hide);
    window.addEventListener("resize", hide);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", close, true);
      window.removeEventListener("blur", hide);
      window.removeEventListener("resize", hide);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu, hide]);

  if (!menu) return null;
  return (
    <div
      ref={ref}
      role="menu"
      className="fixed z-50 min-w-[170px] rounded-md border border-line-strong bg-surface py-1 shadow-xl"
      style={{ left: pos.x, top: pos.y }}
      onKeyDown={(e) => {
        const buttons = Array.from(ref.current?.querySelectorAll("button") ?? []);
        const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
        if (e.key === "ArrowDown") buttons[(i + 1) % buttons.length]?.focus();
        else if (e.key === "ArrowUp") buttons[(i - 1 + buttons.length) % buttons.length]?.focus();
        else return;
        e.preventDefault();
      }}
    >
      {menu.items.map((item, i) => (
        <button
          key={i}
          type="button"
          role="menuitem"
          onClick={() => {
            hide();
            item.onSelect();
          }}
          className={`flex h-7 w-full items-center px-3 text-left text-[12.5px] outline-none hover:bg-surface-3 focus:bg-surface-3 ${
            item.danger ? "text-danger" : ""
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
