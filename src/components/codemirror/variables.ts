import { Decoration, MatchDecorator, ViewPlugin, type DecorationSet, type EditorView, type ViewUpdate } from "@codemirror/view";

const mark = Decoration.mark({ class: "cm-variable" });
const matcher = new MatchDecorator({ regexp: /\{\{[^{}]*?\S[^{}]*?\}\}/g, decoration: () => mark });

/** Colours `{{variables}}` in CodeMirror documents, like the text fields do. */
export const variableHighlight = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = matcher.createDeco(view);
    }
    update(u: ViewUpdate) {
      this.decorations = matcher.updateDeco(u, this.decorations);
    }
  },
  { decorations: (v) => v.decorations },
);
