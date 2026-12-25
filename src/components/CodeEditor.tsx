import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import CodeMirror from "@uiw/react-codemirror";
import { historyField } from "@codemirror/commands";
import { html } from "@codemirror/lang-html";
import { json } from "@codemirror/lang-json";
import { linter, setDiagnostics } from "@codemirror/lint";
import { Prec } from "@codemirror/state";
import { oneDark } from "@codemirror/theme-one-dark";
import { EditorView, keymap } from "@codemirror/view";
import toast from "react-hot-toast";
import { useTheme } from "../context/ThemeContext";
import { CompletionData, ejsSupport } from "../lib/ejsEditor";
import { formatCode } from "../lib/format";

export interface CodeEditorHandle {
  format: () => void;
  goToLine: (line: number) => void;
  insert: (text: string) => void;
}

interface CodeEditorProps {
  /** Identifies the document, so that undo history survives switching files. */
  docKey: string;
  label: string;
  value: string;
  onChange?: (value: string) => void;
  language: "ejs" | "json";
  completions?: CompletionData;
  error?: { line: number | null; message: string } | null;
  onReady?: (editor: CodeEditorHandle) => void;
}

const FIELDS = { history: historyField };
const savedStates = new Map<string, { doc: string; json: unknown }>();

/** Replaces only the part that differs, so the cursor stays where it was. */
function replaceDocument(view: EditorView, next: string) {
  const current = view.state.doc.toString();
  if (current === next) return false;
  let start = 0;
  const shortest = Math.min(current.length, next.length);
  while (start < shortest && current[start] === next[start]) start++;
  let end = 0;
  while (
    end < shortest - start &&
    current[current.length - 1 - end] === next[next.length - 1 - end]
  ) {
    end++;
  }
  view.dispatch({
    changes: {
      from: start,
      to: current.length - end,
      insert: next.slice(start, next.length - end),
    },
  });
  return true;
}

function createHandle(
  view: EditorView,
  language: "ejs" | "json"
): CodeEditorHandle {
  return {
    format: () => {
      const source = view.state.doc.toString();
      formatCode(source, language)
        .then((formatted) => {
          // Don't overwrite anything typed while the formatter was loading.
          if (view.state.doc.toString() === source) {
            replaceDocument(view, formatted);
          }
        })
        .catch(() => toast.error("The formatter could not be loaded"));
    },
    goToLine: (number) => {
      const line = view.state.doc.line(
        Math.min(Math.max(1, number), view.state.doc.lines)
      );
      view.dispatch({
        selection: { anchor: line.from + /^\s*/.exec(line.text)![0].length },
        effects: EditorView.scrollIntoView(line.from, { y: "center" }),
      });
      view.focus();
    },
    insert: (text) => {
      view.dispatch(view.state.replaceSelection(text));
      view.focus();
    },
  };
}

const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(
  function CodeEditor(
    { docKey, label, value, onChange, language, completions, error, onReady },
    ref
  ) {
    const { resolvedCodeTheme } = useTheme();
    const [view, setView] = useState<EditorView | null>(null);
    const completionData = useRef<CompletionData>({ data: {}, partials: [] });
    if (completions) completionData.current = completions;

    const [initialState] = useState(() => {
      const saved = savedStates.get(docKey);
      return saved?.doc === value ? { json: saved.json, fields: FIELDS } : undefined;
    });

    const extensions = useMemo(
      () => [
        language === "ejs"
          ? [html(), ejsSupport(() => completionData.current)]
          : json(),
        // Without a source, but it keeps our own diagnostics when the editor is
        // reconfigured.
        linter(null),
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ "aria-label": label }),
        Prec.highest(
          keymap.of([
            {
              key: "Shift-Alt-f",
              preventDefault: true,
              run: (v) => {
                if (!v.state.readOnly) createHandle(v, language).format();
                return true;
              },
            },
          ])
        ),
      ],
      [language, label]
    );

    useImperativeHandle(
      ref,
      () => ({
        format: () => view && createHandle(view, language).format(),
        goToLine: (line) => view && createHandle(view, language).goToLine(line),
        insert: (text) => view && createHandle(view, language).insert(text),
      }),
      [view, language]
    );

    useEffect(() => {
      if (!view || !onChange) return;
      return () => {
        savedStates.set(docKey, {
          doc: view.state.doc.toString(),
          json: view.state.toJSON(FIELDS),
        });
      };
    }, [view, docKey, onChange]);

    const errorLine = error?.line ?? null;
    const errorMessage = error?.message;
    useEffect(() => {
      if (!view) return;
      const { doc } = view.state;
      if (!errorMessage || errorLine === null || errorLine > doc.lines) {
        view.dispatch(setDiagnostics(view.state, []));
        return;
      }
      const line = doc.line(Math.max(1, errorLine));
      view.dispatch(
        setDiagnostics(view.state, [
          {
            from: line.from + /^\s*/.exec(line.text)![0].length,
            to: line.to,
            severity: "error",
            message: errorMessage,
          },
        ])
      );
    }, [view, errorLine, errorMessage]);

    return (
      <CodeMirror
        value={value}
        onChange={onChange}
        readOnly={!onChange}
        theme={resolvedCodeTheme === "dark" ? oneDark : "light"}
        extensions={extensions}
        initialState={initialState}
        height="100%"
        className={`h-full text-sm code-theme-${resolvedCodeTheme}`}
        basicSetup={{ tabSize: 2 }}
        onCreateEditor={(created) => {
          setView(created);
          onReady?.(createHandle(created, language));
        }}
      />
    );
  }
);

export default CodeEditor;
