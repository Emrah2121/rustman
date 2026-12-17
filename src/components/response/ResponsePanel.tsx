import { lazy, Suspense, useState, type ReactNode } from "react";
import { Check, CircleAlert, Copy, Download, FileQuestion, Inbox, LoaderCircle, WrapText } from "lucide-react";
import { useTabs } from "../../stores/tabs";
import { useResponses } from "../../stores/responses";
import { cancelTab } from "../../lib/send";
import { formatBytes, formatDuration, statusColor } from "../../lib/format";
import { ipc, isTauri, type IpcError } from "../../lib/ipc";
import { showError } from "../../stores/dialogs";
import { suggestFileName } from "../../lib/fileName";
import type { Cookie, HeaderPair, HttpResponseData } from "../../types/response";
import { Tabs } from "../ui/Tabs";
import { Button } from "../ui/Button";
import { IconButton } from "../ui/IconButton";

// CodeMirror is loaded only when the first response is shown.
const CodeView = lazy(() => import("./CodeView"));

type Section = "body" | "headers" | "cookies";

/** Response viewer for the active request tab. */
export function ResponsePanel() {
  const tabId = useTabs((s) => s.activeId);
  const state = useResponses((s) => s.byTab[tabId]);

  return (
    <section className="flex h-full min-h-0 flex-col bg-bg" aria-label="Response">
      {state?.status === "done" ? (
        <ResponseView response={state.response} />
      ) : (
        <>
          <div className="flex h-11 shrink-0 items-center border-t border-line px-4">
            <span className="text-[14px] font-semibold">Response</span>
          </div>
          {!state && (
            <Placeholder icon={<Inbox size={32} />} title="No response yet">
              Enter a URL and click Send to see the status, timing, size, headers and body here.
            </Placeholder>
          )}
          {state?.status === "loading" && (
            <Placeholder icon={<LoaderCircle size={28} className="animate-spin" />} title="Sending request…">
              <Button className="mt-2" onClick={() => cancelTab(tabId)}>
                Cancel
              </Button>
            </Placeholder>
          )}
          {state?.status === "error" && <ErrorView error={state.error} />}
        </>
      )}
    </section>
  );
}

const ERROR_TITLES: Record<string, string> = {
  invalid_input: "Invalid request",
  timeout: "Request timed out",
  connection: "Could not connect",
  tls: "Secure connection failed",
  cancelled: "Request cancelled",
  http: "Request failed",
};

function ErrorView({ error }: { error: IpcError }) {
  const cancelled = error.kind === "cancelled";
  return (
    <Placeholder
      icon={<CircleAlert size={30} className={cancelled ? "" : "text-danger"} />}
      title={ERROR_TITLES[error.kind] ?? "Something went wrong"}
    >
      <span className="select-text break-words">
        {cancelled
          ? "The request was cancelled before a response arrived."
          : // The title already says what kind of error it is.
            error.message.replace(/^invalid input:\s*/i, "")}
      </span>
      {/Undefined variable/.test(error.message) && (
        <span className="mt-1.5 text-faint">Tip: hover a blue {"{{variable}}"} in the request to set its value.</span>
      )}
    </Placeholder>
  );
}

function Placeholder({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-muted">
      {icon}
      <p className="text-[13px] text-fg">{title}</p>
      {children && <div className="flex max-w-md flex-col items-center text-[12px]">{children}</div>}
    </div>
  );
}

function ResponseView({ response }: { response: HttpResponseData }) {
  const [section, setSection] = useState<Section>("body");
  const totalBytes = response.size.bodyBytes + response.size.headersBytes;

  return (
    <>
      <Tabs<Section>
        value={section}
        onChange={setSection}
        items={[
          { id: "body", label: "Body" },
          { id: "headers", label: "Headers", count: response.headers.length },
          { id: "cookies", label: "Cookies", count: response.cookies.length },
        ]}
        right={
          <div className="flex items-center gap-3 text-[12px]">
            <span className="font-medium" style={{ color: statusColor(response.status) }} title={response.httpVersion}>
              {response.status} {response.statusText}
            </span>
            <Meta label="Time" title={`Headers received after ${formatDuration(response.timing.headersMs)}`}>
              {formatDuration(response.timing.totalMs)}
            </Meta>
            <Meta
              label="Size"
              title={`Body ${formatBytes(response.size.bodyBytes)} · Headers ${formatBytes(response.size.headersBytes)}`}
            >
              {formatBytes(totalBytes)}
            </Meta>
          </div>
        }
      />
      <div className="min-h-0 flex-1">
        {section === "body" && <BodyView response={response} />}
        {section === "headers" && <HeadersTable headers={response.headers} />}
        {section === "cookies" && <CookiesTable cookies={response.cookies} />}
      </div>
    </>
  );
}

function Meta({ label, title, children }: { label: string; title: string; children: ReactNode }) {
  return (
    <span className="text-muted" title={title}>
      {label}: <span className="text-[var(--m-get)]">{children}</span>
    </span>
  );
}

function BodyView({ response }: { response: HttpResponseData }) {
  const [mode, setMode] = useState<"pretty" | "raw">("pretty");
  const [wrap, setWrap] = useState(false);
  const [copied, setCopied] = useState(false);
  const body = response.body;

  if (body.kind === "empty") {
    return <Placeholder icon={<Inbox size={28} />} title="This response has no body" />;
  }
  if (body.kind === "binary") {
    return (
      <Placeholder icon={<FileQuestion size={30} />} title="Binary response">
        {response.contentType ?? "Unknown content type"} · {formatBytes(response.size.bodyBytes)}
        <br />
        Binary content is not displayed as text.
        <SaveResponseButton response={response} className="mt-3" labelled />
      </Placeholder>
    );
  }

  const shown = mode === "pretty" && body.pretty ? body.pretty : body.text;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-9 shrink-0 items-center gap-2 px-3">
        <div className="flex rounded border border-line p-0.5" role="radiogroup" aria-label="Body view">
          {(["pretty", "raw"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={`h-6 rounded-sm px-2.5 text-[12px] capitalize ${
                mode === m ? "bg-surface-3 text-fg" : "text-muted hover:text-fg"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        <span className="font-mono text-[11px] uppercase text-faint">{body.language}</span>
        {body.truncated && (
          <span className="text-[12px] text-[var(--m-post)]">
            Large body: showing the first 20 MB of {formatBytes(response.size.bodyBytes)}
          </span>
        )}
        <div className="ml-auto flex items-center gap-1">
          <IconButton label={wrap ? "Disable line wrap" : "Wrap lines"} active={wrap} onClick={() => setWrap(!wrap)}>
            <WrapText size={14} />
          </IconButton>
          <IconButton label={copied ? "Copied" : "Copy response body"} onClick={copy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
          </IconButton>
          <SaveResponseButton response={response} />
        </div>
      </div>
      <div className="min-h-0 flex-1 border-t border-line">
        <Suspense fallback={null}>
          <CodeView text={shown} language={mode === "raw" ? "text" : body.language} wrap={wrap} />
        </Suspense>
      </div>
    </div>
  );
}

/** Saves the response body to a file chosen in the system save dialog. */
function SaveResponseButton({
  response,
  className = "",
  labelled = false,
}: {
  response: HttpResponseData;
  className?: string;
  labelled?: boolean;
}) {
  const [saved, setSaved] = useState(false);
  if (!isTauri() || !response.id) return null;
  const save = async () => {
    try {
      const path = await ipc.saveResponse(response.id, suggestFileName(response.url, response.contentType));
      if (path) {
        setSaved(true);
        setTimeout(() => setSaved(false), 1500);
      }
    } catch (e) {
      void showError("Could not save the response", e);
    }
  };
  const truncated = response.body.kind !== "empty" && response.body.truncated;
  const label = saved
    ? "Saved"
    : truncated
      ? "Save response to file (only the first 20 MB was received)"
      : "Save response to file";
  if (labelled) {
    return (
      <Button className={className} onClick={() => void save()} title={label}>
        {saved ? <Check size={14} /> : <Download size={14} />} {saved ? "Saved" : "Save to file"}
      </Button>
    );
  }
  return (
    <IconButton label={label} className={className} onClick={() => void save()}>
      {saved ? <Check size={14} /> : <Download size={14} />}
    </IconButton>
  );
}

function HeadersTable({ headers }: { headers: HeaderPair[] }) {
  if (headers.length === 0) return <Placeholder icon={<Inbox size={28} />} title="No headers" />;
  return (
    <div className="h-full overflow-auto p-3">
      <table className="w-full table-fixed border-collapse text-[12px]">
        <colgroup>
          <col className="w-[32%]" />
          <col />
        </colgroup>
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wide text-faint">
            <th className="border border-line px-2 py-1 font-medium">Name</th>
            <th className="border border-line px-2 py-1 font-medium">Value</th>
          </tr>
        </thead>
        <tbody className="select-text font-mono">
          {headers.map((h, i) => (
            <tr key={i}>
              <td className="border border-line px-2 py-1.5 align-top break-words text-muted">{h.name}</td>
              <td className="border border-line px-2 py-1.5 align-top break-all">{h.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CookiesTable({ cookies }: { cookies: Cookie[] }) {
  if (cookies.length === 0) {
    return (
      <Placeholder icon={<Inbox size={28} />} title="No cookies">
        This response did not set any cookies.
      </Placeholder>
    );
  }
  const cols = ["Name", "Value", "Domain", "Path", "Expires", "HttpOnly", "Secure", "SameSite"];
  return (
    <div className="h-full overflow-auto p-3">
      <table className="w-full border-collapse text-[12px]">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wide text-faint">
            {cols.map((c) => (
              <th key={c} className="border border-line px-2 py-1 font-medium whitespace-nowrap">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="select-text font-mono">
          {cookies.map((c, i) => (
            <tr key={i}>
              <td className="border border-line px-2 py-1.5">{c.name}</td>
              <td className="max-w-[280px] border border-line px-2 py-1.5 break-all">{c.value}</td>
              <td className="border border-line px-2 py-1.5">{c.domain ?? "—"}</td>
              <td className="border border-line px-2 py-1.5">{c.path ?? "—"}</td>
              <td className="border border-line px-2 py-1.5">{c.expires ?? (c.maxAge ? `Max-Age ${c.maxAge}` : "Session")}</td>
              <td className="border border-line px-2 py-1.5">{c.httpOnly ? "Yes" : "No"}</td>
              <td className="border border-line px-2 py-1.5">{c.secure ? "Yes" : "No"}</td>
              <td className="border border-line px-2 py-1.5">{c.sameSite ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
