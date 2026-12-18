import { useState } from "react";
import { useActiveRequest, useTabs } from "../../stores/tabs";
import { activeCount } from "../../lib/request";
import { buildUrl } from "../../lib/urlParams";
import { Tabs } from "../ui/Tabs";
import { KeyValueTable } from "../ui/KeyValueTable";
import { RequestHeader } from "./RequestHeader";
import { UrlBar } from "./UrlBar";
import { AuthPanel } from "./AuthPanel";
import { BodyPanel } from "./BodyPanel";

type Section = "params" | "auth" | "headers" | "body" | "scripts";

export function RequestEditor() {
  const request = useActiveRequest();
  const update = useTabs((s) => s.update);
  const [section, setSection] = useState<Section>("params");

  return (
    <section className="flex h-full min-h-0 flex-col bg-bg" aria-label="Request">
      <RequestHeader request={request} />
      <UrlBar request={request} />
      <Tabs<Section>
        value={section}
        onChange={setSection}
        items={[
          { id: "params", label: "Params", dot: activeCount(request.params) > 0 },
          { id: "auth", label: "Authorization", dot: request.auth.type !== "none" },
          { id: "headers", label: "Headers", count: activeCount(request.headers) },
          { id: "body", label: "Body", dot: request.body.mode !== "none" },
          { id: "scripts", label: "Scripts" },
        ]}
      />
      <div className="min-h-0 flex-1 overflow-auto">
        {section === "params" && (
          <div className="px-4 py-2">
            <p className="mb-2 text-[13px] text-muted">Query Params</p>
            <KeyValueTable
              rows={request.params}
              onChange={(params) => update(request.id, { params, url: buildUrl(request.url, params) })}
              keyPlaceholder="Key"
            />
          </div>
        )}
        {section === "auth" && <AuthPanel auth={request.auth} onChange={(auth) => update(request.id, { auth })} />}
        {section === "headers" && (
          <div className="px-4 py-2">
            <KeyValueTable
              rows={request.headers}
              onChange={(headers) => update(request.id, { headers })}
              keyPlaceholder="Key"
              headerSuggestions
            />
          </div>
        )}
        {section === "body" && (
          <BodyPanel docId={request.id} body={request.body} onChange={(body) => update(request.id, { body })} />
        )}
        {section === "scripts" && (
          <div className="max-w-xl px-4 py-3 text-[13px] leading-relaxed text-muted">
            <p className="mb-1 font-medium text-fg">Scripts are planned for a future release.</p>
            <p>
              Pre-request and test scripts will run in an isolated sandbox. Scripts that come from imported collections
              are never executed automatically.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
