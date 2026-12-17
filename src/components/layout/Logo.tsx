/** Rustman mark: a stylised "R" with a signal dot. Original artwork. */
export function Logo({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#1c1f26" />
      <path
        d="M18 46V18h15a9 9 0 0 1 0 18H24m9 0 11 10"
        fill="none"
        stroke="#f07a3a"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="46" cy="20" r="4" fill="#4fb3a9" />
    </svg>
  );
}
