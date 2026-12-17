import { Save } from "lucide-react";
import type { RequestDraft } from "../../types/request";
import { useTabs } from "../../stores/tabs";
import { useResponses } from "../../stores/responses";
import { cancelTab, sendTab } from "../../lib/send";
import { saveTab } from "../../lib/collectionActions";
import { paramsFromUrl } from "../../lib/urlParams";
import { Button } from "../ui/Button";
import { MethodSelect } from "./MethodSelect";

export const URL_INPUT_ID = "request-url";

export function UrlBar({ request }: { request: RequestDraft }) {
  const update = useTabs((s) => s.update);
  const loading = useResponses((s) => s.byTab[request.id]?.status === "loading");

  return (
    <div className="flex shrink-0 items-center gap-2 px-3 py-2">
      <div className="flex h-8 min-w-0 flex-1 items-stretch rounded border border-line bg-surface focus-within:border-focus">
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
          placeholder="Enter a URL, e.g. https://api.example.com/users"
          spellCheck={false}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent px-3 font-mono text-[12.5px] outline-none placeholder:font-sans placeholder:text-faint"
        />
      </div>
      {loading ? (
        <Button className="h-8 w-[84px] justify-center" onClick={() => cancelTab(request.id)} title="Cancel the request">
          Cancel
        </Button>
      ) : (
        <Button
          variant="primary"
          className="h-8 w-[84px] justify-center"
          onClick={() => void sendTab(request.id)}
          title="Send (Ctrl+Enter)"
        >
          Send
        </Button>
      )}
      <Button className="h-8" title="Save (Ctrl+S)" onClick={() => void saveTab(request.id)}>
        <Save size={14} />
        Save
      </Button>
    </div>
  );
}
