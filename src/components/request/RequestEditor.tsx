import { useState } from "react";
import { useActiveRequest, useTabs } from "../../stores/tabs";
import { activeCount } from "../../lib/request";
import { buildUrl } from "../../lib/urlParams";
import { Tabs } from "../ui/Tabs";
import { KeyValueTable } from "../ui/KeyValueTable";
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
      <UrlBar request={request} />
      <Tabs<Section>
        value={section}
        onChange={setSection}
        items={[
          { id: "params", label: "Params", badge: activeCount(request.params) },
          { id: "auth", label: "Authorization" },
          { id: "headers", label: "Headers", badge: activeCount(request.headers) },
          { id: "body", label: "Body" },
          { id: "scripts", label: "Scripts" },
        ]}
      />
      <div className="min-h-0 flex-1 overflow-auto">
        {section === "params" && (
          <div className="p-3">
            <KeyValueTable
              rows={request.params}
              onChange={(params) => update(request.id, { params, url: buildUrl(request.url, params) })}
              keyPlaceholder="Parameter"
            />
          </div>
        )}
        {section === "auth" && <AuthPanel auth={request.auth} onChange={(auth) => update(request.id, { auth })} />}
        {section === "headers" && (
          <div className="p-3">
            <KeyValueTable rows={request.headers} onChange={(headers) => update(request.id, { headers })} keyPlaceholder="Header" />
          </div>
        )}
        {section === "body" && <BodyPanel body={request.body} onChange={(body) => update(request.id, { body })} />}
        {section === "scripts" && (
          <div className="max-w-xl p-3 text-[12px] leading-relaxed text-muted">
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
