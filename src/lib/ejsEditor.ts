import type {
  CompletionContext,
  CompletionResult,
} from "@codemirror/autocomplete";
import { htmlLanguage } from "@codemirror/lang-html";
import { EditorState, RangeSetBuilder, StateField } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView } from "@codemirror/view";

export interface CompletionData {
  data: Record<string, unknown>;
  partials: string[];
}

const tagMark = Decoration.mark({ class: "cm-ejs" });
const delimiterMark = Decoration.mark({ class: "cm-ejs-delimiter" });

function findTags(state: EditorState): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const pattern = /(<%[-_=#%]?)[\s\S]*?([-_]?%>)/g;
  const source = state.doc.toString();
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source))) {
    const from = match.index;
    const to = from + match[0].length;
    builder.add(from, to, tagMark);
    builder.add(from, from + match[1].length, delimiterMark);
    builder.add(to - match[2].length, to, delimiterMark);
  }
  return builder.finish();
}

const highlightTags = StateField.define<DecorationSet>({
  create: findTags,
  update: (tags, tr) => (tr.docChanged ? findTags(tr.state) : tags),
  provide: (field) => EditorView.decorations.from(field),
});

function lookUp(data: unknown, path: string[]): unknown {
  let value = data;
  for (const key of path) {
    if (typeof value !== "object" || value === null) return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

function complete(
  context: CompletionContext,
  { data, partials }: CompletionData
): CompletionResult | null {
  const before = context.state.sliceDoc(
    Math.max(0, context.pos - 2000),
    context.pos
  );
  // Only inside an open <% ... tag.
  if (before.lastIndexOf("<%") <= before.lastIndexOf("%>")) return null;

  const include = /include\(\s*['"]([\w./-]*)$/.exec(before);
  if (include) {
    return {
      from: context.pos - include[1].length,
      options: partials.map((name) => ({
        label: `./components/${name}`,
        type: "text",
      })),
    };
  }

  const word = /[\w$.]*$/.exec(before)![0];
  if (!word && !context.explicit) return null;
  const path = word.split(".");
  const last = path.pop()!;
  const scope = lookUp(data, path);
  if (typeof scope !== "object" || scope === null || Array.isArray(scope)) {
    return null;
  }
  const options = Object.entries(scope).map(([key, value]) => ({
    label: key,
    type: "variable",
    detail: Array.isArray(value)
      ? "list"
      : typeof value === "object"
        ? "object"
        : String(value).slice(0, 30),
    boost: 1,
  }));
  if (path.length === 0) {
    options.push({ label: "include", type: "function", detail: "partial", boost: 0 });
  }
  return { from: context.pos - last.length, options, validFor: /^[\w$]*$/ };
}

/** EJS highlighting, and completion of the template's variables and partials. */
export function ejsSupport(getData: () => CompletionData) {
  return [
    highlightTags,
    htmlLanguage.data.of({
      autocomplete: (context: CompletionContext) => complete(context, getData()),
    }),
  ];
}
