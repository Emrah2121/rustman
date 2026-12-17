import type { RequestDraft } from "../../types/request";
import { useTabs } from "../../stores/tabs";
import { useResponses } from "../../stores/responses";
import { cancelTab, sendTab } from "../../lib/send";
import { paramsFromUrl } from "../../lib/urlParams";
import { MethodSelect } from "./MethodSelect";

export const URL_INPUT_ID = "request-url";

export function UrlBar({ request }: { request: RequestDraft }) {
  const update = useTabs((s) => s.update);
  const loading = useResponses((s) => s.byTab[request.id]?.status === "loading");

  return (
    <div className="flex shrink-0 items-center gap-2 px-4 pb-2">
      <div className="flex h-10 min-w-0 flex-1 items-stretch rounded-md border border-line-strong bg-surface focus-within:border-focus">
        <MethodSelect value={request.method} onChange={(method) => update(request.id, { method })} />
        <input
          id={URL_INPUT_ID}
          type="text"
          value={request.url}
          onChange={(e) =>
            update(request.id, { url: e.target.value, params: paramsFromUrl(e.target.value, request.params) })
          }
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
              e.preventDefault();
              void sendTab(request.id);
            }
          }}
          placeholder="Enter URL or paste text"
          spellCheck={false}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent px-3 text-[14px] outline-none placeholder:text-faint"
        />
      </div>
      {loading ? (
        <button
          type="button"
          onClick={() => cancelTab(request.id)}
          title="Cancel the request"
          className="h-10 w-[104px] shrink-0 rounded-md border border-line-strong bg-surface text-[14px] font-semibold hover:bg-surface-2"
        >
          Cancel
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void sendTab(request.id)}
          title="Send (Ctrl+Enter)"
          className="h-10 w-[104px] shrink-0 rounded-md bg-primary text-[14px] font-semibold text-primary-fg hover:bg-primary-hover"
        >
          Send
        </button>
      )}
    </div>
  );
}
