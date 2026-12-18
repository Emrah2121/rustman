import { EditorView } from "@codemirror/view";
import { HighlightStyle } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";

export const MONO = '"JetBrains Mono", "Cascadia Code", "SF Mono", Menlo, Consolas, monospace';

// Colours come from CSS variables, so editors follow the app theme without
// being recreated.
export const editorTheme = EditorView.theme({
  "&": { height: "100%", fontSize: "13px", backgroundColor: "var(--bg)", color: "var(--text)" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: MONO, lineHeight: "1.6" },
  ".cm-content": { caretColor: "var(--text)" },
  ".cm-cursor": { borderLeftColor: "var(--text)" },
  ".cm-gutters": { backgroundColor: "var(--bg)", color: "var(--text-faint)", border: "none" },
  ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "transparent" },
  ".cm-lineNumbers .cm-gutterElement": { padding: "0 6px 0 16px", minWidth: "40px" },
  ".cm-foldGutter .cm-gutterElement": {
    width: "22px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    paddingRight: "4px",
  },
  ".cm-fold-marker": {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: "18px",
    height: "18px",
    borderRadius: "4px",
    color: "var(--text-faint)",
    cursor: "pointer",
    transition: "transform 120ms ease, color 120ms ease",
  },
  ".cm-fold-marker:hover": { color: "var(--text)", backgroundColor: "var(--surface-2)" },
  ".cm-fold-marker.is-closed": { transform: "rotate(-90deg)", color: "var(--text-muted)" },
  ".cm-foldPlaceholder": {
    margin: "0 3px",
    padding: "0 5px",
    border: "1px solid var(--border)",
    borderRadius: "4px",
    backgroundColor: "var(--surface-2)",
    color: "var(--text-muted)",
    cursor: "pointer",
  },
  ".cm-placeholder": { color: "var(--text-faint)" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": {
    backgroundColor: "color-mix(in srgb, var(--focus) 25%, transparent) !important",
  },
  ".cm-matchingBracket": { backgroundColor: "color-mix(in srgb, var(--focus) 20%, transparent)", outline: "none" },
  ".cm-selectionMatch": { backgroundColor: "color-mix(in srgb, var(--focus) 15%, transparent)" },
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
  ".cm-variable, .cm-variable *": { color: "var(--link) !important" },
  ".cm-variable": { backgroundColor: "color-mix(in srgb, var(--link) 12%, transparent)", borderRadius: "3px" },
});

export const highlightStyle = HighlightStyle.define([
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

/** A chevron for the fold gutter: points down when open, right when folded. */
export function foldMarker(open: boolean): HTMLElement {
  const el = document.createElement("span");
  el.className = open ? "cm-fold-marker" : "cm-fold-marker is-closed";
  el.title = open ? "Fold" : "Unfold";
  el.innerHTML =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  return el;
}
