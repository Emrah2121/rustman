import { useEffect, useRef } from "react";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap, lineNumbers } from "@codemirror/view";
import { codeFolding, foldGutter, syntaxHighlighting } from "@codemirror/language";
import { editorTheme, highlightStyle, foldMarker } from "../codemirror/theme";
import { highlightSelectionMatches, search, searchKeymap } from "@codemirror/search";
import { defaultKeymap } from "@codemirror/commands";
import { json } from "@codemirror/lang-json";
import { html } from "@codemirror/lang-html";
import { xml } from "@codemirror/lang-xml";
import type { BodyLanguage } from "../../types/response";

/** Above this size syntax highlighting is skipped to keep the UI responsive. */
const HIGHLIGHT_LIMIT = 2_000_000;

// The viewer is read-only: hide the caret.
const readOnlyTheme = EditorView.theme({ ".cm-content": { caretColor: "transparent" } });

function languageExtension(language: BodyLanguage): Extension {
  switch (language) {
    case "json":
      return json();
    case "html":
      return html();
    case "xml":
      return xml();
    default:
      return [];
  }
}

interface Props {
  text: string;
  language: BodyLanguage;
  wrap?: boolean;
}

/** Read-only code viewer with syntax highlighting, folding and Ctrl+F search. */
export default function CodeView({ text, language, wrap = false }: Props) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!host.current) return;
    const highlightable = text.length <= HIGHLIGHT_LIMIT;
    const view = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: text,
        extensions: [
          EditorState.readOnly.of(true),
          EditorView.editable.of(false),
          EditorView.contentAttributes.of({ tabindex: "0", "aria-label": "Response body" }),
          lineNumbers(),
          highlightable ? [codeFolding(), foldGutter({ markerDOM: foldMarker }), languageExtension(language)] : [],
          syntaxHighlighting(highlightStyle),
          search({ top: true }),
          highlightSelectionMatches(),
          keymap.of([...searchKeymap, ...defaultKeymap]),
          wrap ? EditorView.lineWrapping : [],
          editorTheme,
          readOnlyTheme,
        ],
      }),
    });
    return () => view.destroy();
  }, [text, language, wrap]);

  return <div ref={host} className="h-full min-h-0 overflow-hidden" />;
}
