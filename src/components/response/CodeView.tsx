import { useEffect, useRef } from "react";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap, lineNumbers } from "@codemirror/view";
import { HighlightStyle, codeFolding, foldGutter, syntaxHighlighting } from "@codemirror/language";
import { highlightSelectionMatches, search, searchKeymap } from "@codemirror/search";
import { defaultKeymap } from "@codemirror/commands";
import { json } from "@codemirror/lang-json";
import { html } from "@codemirror/lang-html";
import { xml } from "@codemirror/lang-xml";
import { tags as t } from "@lezer/highlight";
import type { BodyLanguage } from "../../types/response";

/** Above this size syntax highlighting is skipped to keep the UI responsive. */
const HIGHLIGHT_LIMIT = 2_000_000;

const MONO = '"JetBrains Mono", "Cascadia Code", "SF Mono", Menlo, Consolas, monospace';

// Colours come from CSS variables, so the editor follows the app theme
// without being recreated.
const theme = EditorView.theme({
  "&": { height: "100%", fontSize: "12.5px", backgroundColor: "var(--bg)", color: "var(--text)" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: MONO, lineHeight: "1.55" },
  ".cm-content": { caretColor: "transparent" },
  ".cm-gutters": { backgroundColor: "var(--bg)", color: "var(--text-faint)", border: "none" },
  ".cm-foldGutter span": { color: "var(--text-faint)" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": {
    backgroundColor: "color-mix(in srgb, var(--focus) 30%, transparent) !important",
  },
  ".cm-selectionMatch": { backgroundColor: "color-mix(in srgb, var(--focus) 18%, transparent)" },
  ".cm-searchMatch": { backgroundColor: "color-mix(in srgb, var(--m-post) 35%, transparent)" },
  ".cm-searchMatch-selected": { backgroundColor: "color-mix(in srgb, var(--accent) 55%, transparent)" },
  ".cm-panels": { backgroundColor: "var(--surface)", color: "var(--text)" },
  ".cm-panels.cm-panels-top": { borderBottom: "1px solid var(--border)" },
  ".cm-panel.cm-search": { padding: "6px 8px", fontFamily: "inherit", fontSize: "12px" },
  ".cm-panel.cm-search input, .cm-panel.cm-search button": {
    fontSize: "12px",
    borderRadius: "4px",
    border: "1px solid var(--border)",
    background: "var(--bg)",
    color: "var(--text)",
    backgroundImage: "none",
  },
  ".cm-panel.cm-search label": { fontSize: "12px" },
  ".cm-button:active": { backgroundImage: "none" },
});

const highlight = HighlightStyle.define([
  { tag: t.propertyName, color: "var(--syn-key)" },
  { tag: [t.string, t.attributeValue], color: "var(--syn-string)" },
  { tag: t.number, color: "var(--syn-number)" },
  { tag: t.bool, color: "var(--syn-bool)" },
  { tag: t.null, color: "var(--syn-null)" },
  { tag: [t.tagName], color: "var(--syn-tag)" },
  { tag: t.attributeName, color: "var(--syn-attr)" },
  { tag: [t.punctuation, t.separator, t.bracket, t.angleBracket], color: "var(--syn-punct)" },
  { tag: [t.comment, t.meta, t.processingInstruction, t.documentMeta], color: "var(--text-faint)" },
]);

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
          highlightable ? [codeFolding(), foldGutter(), languageExtension(language)] : [],
          syntaxHighlighting(highlight),
          search({ top: true }),
          highlightSelectionMatches(),
          keymap.of([...searchKeymap, ...defaultKeymap]),
          wrap ? EditorView.lineWrapping : [],
          theme,
        ],
      }),
    });
    return () => view.destroy();
  }, [text, language, wrap]);

  return <div ref={host} className="h-full min-h-0 overflow-hidden" />;
}
