import { useEffect, useRef } from "react";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, placeholder as placeholderExt } from "@codemirror/view";
import { bracketMatching, indentOnInput, syntaxHighlighting } from "@codemirror/language";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { highlightSelectionMatches, search, searchKeymap } from "@codemirror/search";
import { json } from "@codemirror/lang-json";
import { editorTheme, highlightStyle } from "../codemirror/theme";
import { variableHighlight } from "../codemirror/variables";

interface Props {
  /** Identifies the document; a new value starts a fresh editor (and undo history). */
  docId: string;
  value: string;
  language: "json" | "text";
  onChange: (value: string) => void;
}

/** Editable request body with line numbers, JSON highlighting and undo. */
export default function BodyEditor({ docId, value, language, onChange }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const changeRef = useRef(onChange);
  changeRef.current = onChange;

  useEffect(() => {
    if (!host.current) return;
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          history(),
          indentOnInput(),
          bracketMatching(),
          language === "json" ? json() : [],
          syntaxHighlighting(highlightStyle),
          variableHighlight,
          search({ top: true }),
          highlightSelectionMatches(),
          keymap.of([indentWithTab, ...historyKeymap, ...searchKeymap, ...defaultKeymap]),
          placeholderExt(language === "json" ? '{\n  "name": "value"\n}' : "Request body"),
          EditorView.contentAttributes.of({ "aria-label": "Request body" }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) changeRef.current(u.state.doc.toString());
          }),
          editorTheme,
        ],
      }),
    });
    view.current = v;
    return () => {
      v.destroy();
      view.current = null;
    };
    // The value is synced below; recreating on each keystroke would lose the cursor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId, language]);

  // Apply outside changes (Beautify, reopening a saved request).
  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value) {
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
    }
  }, [value]);

  return <div ref={host} className="h-full min-h-0 overflow-hidden" />;
}
