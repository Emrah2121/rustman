import { useLayout } from "../../stores/layout";
import { SplitPane } from "../ui/SplitPane";
import { RequestTabsBar } from "../request/RequestTabsBar";
import { RequestEditor } from "../request/RequestEditor";
import { ResponsePanel } from "../response/ResponsePanel";
import { ErrorBoundary } from "../ui/ErrorBoundary";

const editor = (
  <ErrorBoundary area="The request editor">
    <RequestEditor />
  </ErrorBoundary>
);
const response = (
  <ErrorBoundary area="The response viewer">
    <ResponsePanel />
  </ErrorBoundary>
);

/** Center area: open request tabs, request editor and response viewer. */
export function Workspace() {
  const layout = useLayout((s) => s.responseLayout);
  const size = useLayout((s) => s.editorSize);
  const setSize = useLayout((s) => s.setEditorSize);

  return (
    <div className="flex h-full min-w-0 flex-col">
      <RequestTabsBar />
      <SplitPane
        className="flex-1"
        direction={layout === "stacked" ? "vertical" : "horizontal"}
        size={size}
        onResize={setSize}
        minFirst={layout === "stacked" ? 150 : 320}
        minSecond={layout === "stacked" ? 120 : 280}
        label="Resize request and response"
        first={editor}
        second={response}
      />
    </div>
  );
}
