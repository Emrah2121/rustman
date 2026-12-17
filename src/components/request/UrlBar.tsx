import { Save, Send } from "lucide-react";
import type { RequestDraft } from "../../types/request";
import { useTabs } from "../../stores/tabs";
import { Button } from "../ui/Button";
import { MethodSelect } from "./MethodSelect";

export const URL_INPUT_ID = "request-url";

export function UrlBar({ request }: { request: RequestDraft }) {
  const update = useTabs((s) => s.update);

  return (
    <div className="flex shrink-0 items-center gap-2 px-3 py-2">
      <div className="flex h-8 min-w-0 flex-1 items-stretch rounded border border-line bg-surface focus-within:border-focus">
        <MethodSelect value={request.method} onChange={(method) => update(request.id, { method })} />
        <input
          id={URL_INPUT_ID}
          type="text"
          value={request.url}
          onChange={(e) => update(request.id, { url: e.target.value })}
          placeholder="Enter a URL, e.g. https://api.example.com/users or {{BASE_URL}}/users"
          spellCheck={false}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent px-3 font-mono text-[12.5px] outline-none placeholder:font-sans placeholder:text-faint"
        />
      </div>
      {/* The HTTP engine is implemented in the next development phase. */}
      <Button variant="primary" disabled className="h-8 px-4" title="Sending requests is not available in this build yet">
        <Send size={14} />
        Send
      </Button>
      <Button disabled className="h-8" title="Saving requests is not available in this build yet">
        <Save size={14} />
        Save
      </Button>
    </div>
  );
}
