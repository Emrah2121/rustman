/** Rustman logo mark (gear "R"). */
export function Logo({ size = 22 }: { size?: number }) {
  return <img src="/rustman.png" width={size} height={size} alt="" draggable={false} className="shrink-0" />;
}

/** "RustMan" wordmark, matching the brand artwork. */
export function Wordmark() {
  return (
    <span className="text-[14px] font-bold tracking-tight">
      Rust<span className="text-accent">Man</span>
    </span>
  );
}
