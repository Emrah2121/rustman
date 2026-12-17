import { Inbox } from "lucide-react";

/** Response viewer. Shows an empty state until a request has been sent. */
export function ResponsePanel() {
  return (
    <section className="flex h-full min-h-0 flex-col bg-bg" aria-label="Response">
      <div className="flex h-9 shrink-0 items-center border-b border-line px-3">
        <span className="text-[12px] font-medium text-muted">Response</span>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-muted">
        <Inbox size={32} />
        <p className="text-[13px] text-fg">No response yet</p>
        <p className="max-w-xs text-[12px]">Send a request to see its status, timing, size, headers and body here.</p>
      </div>
    </section>
  );
}
