import type { ButtonHTMLAttributes, ReactNode } from "react";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
  children: ReactNode;
}

/** Square icon-only button. `label` is used for the tooltip and screen readers. */
export function IconButton({ label, active, className = "", children, ...rest }: Props) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={`inline-flex h-7 w-7 items-center justify-center rounded text-muted hover:bg-surface-3 hover:text-fg disabled:pointer-events-none disabled:opacity-40 ${
        active ? "bg-surface-3 text-fg" : ""
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
