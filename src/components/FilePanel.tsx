import { useCallback, useMemo, useRef } from "react";
import {
  Code,
  CornerDownLeft,
  Download,
  Pencil,
  Plus,
  Trash2,
  Wand2,
} from "lucide-react";
import { useDialog } from "../context/DialogContext";
import type { RenderError } from "../hooks/useRender";
import { downloadFile } from "../lib/browser";
import { partialNameError, Template } from "../lib/workspace";
import CodeEditor, { CodeEditorHandle } from "./CodeEditor";
import { BarButton, ToolButton } from "./ui";

interface FilePanelProps {
  template: Template;
  updateTemplate: (
    change: Partial<Template> | ((template: Template) => Partial<Template>)
  ) => void;
  activeFile: string;
  setActiveFile: (file: string) => void;
  data: Record<string, unknown>;
  error: RenderError | null;
  onReady: (file: string, editor: CodeEditorHandle) => void;
}

function includeTag(name: string) {
  return `<%- include('./components/${name}') %>`;
}

export default function FilePanel({
  template,
  updateTemplate,
  activeFile,
  setActiveFile,
  data,
  error,
  onReady,
}: FilePanelProps) {
  const dialog = useDialog();
  const editor = useRef<CodeEditorHandle>(null);
  const partialNames = Object.keys(template.partials);
  const isPartial = activeFile !== "body";
  const source = isPartial ? template.partials[activeFile] : template.body;

  const handleChange = useCallback(
    (value: string) =>
      updateTemplate((current) =>
        activeFile === "body"
          ? { body: value }
          : { partials: { ...current.partials, [activeFile]: value } }
      ),
    [activeFile, updateTemplate]
  );

  const names = partialNames.join(",");
  const completions = useMemo(
    () => ({ data, partials: names ? names.split(",") : [] }),
    [data, names]
  );

  const addPartial = async () => {
    const name = await dialog({
      title: "Add a partial",
      message: "A reusable piece, such as a button or a card, that you include in the body.",
      confirmLabel: "Add",
      input: {
        label: "Name",
        value: "",
        validate: (value) => partialNameError(value, partialNames),
      },
    });
    if (!name) return;
    updateTemplate((current) => ({
      partials: { ...current.partials, [name]: "" },
    }));
    setActiveFile(name);
  };

  const renamePartial = async () => {
    const name = await dialog({
      title: `Rename “${activeFile}”`,
      message: "Includes of this partial are updated too.",
      confirmLabel: "Rename",
      input: {
        label: "Name",
        value: activeFile,
        validate: (value) =>
          partialNameError(value, partialNames.filter((n) => n !== activeFile)),
      },
    });
    if (!name || name === activeFile) return;
    const pattern = new RegExp(
      `(include\\(\\s*['"](?:[^'"]*/)?)${activeFile}(?=(?:\\.ejs)?['"])`,
      "g"
    );
    const update = (code: string) =>
      code.replace(pattern, (_match, before: string) => before + name);
    updateTemplate((current) => ({
      body: update(current.body),
      partials: Object.fromEntries(
        Object.entries(current.partials).map(([key, code]) => [
          key === activeFile ? name : key,
          update(code),
        ])
      ),
    }));
    setActiveFile(name);
  };

  const deletePartial = async () => {
    const confirmed = await dialog({
      title: `Delete “${activeFile}”?`,
      message: "Templates that include it will show an error until you remove the include.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (confirmed === null) return;
    setActiveFile("body");
    updateTemplate((current) => {
      const partials = { ...current.partials };
      delete partials[activeFile];
      return { partials };
    });
  };

  const insertInBody = () => {
    const tag = includeTag(activeFile);
    updateTemplate(({ body }) => {
      if (activeFile === "header") return { body: `${tag}\n${body}` };
      // Everything else goes at the end, but above the footer.
      const footer = /^[ \t]*<%-\s*include\(\s*['"][^'"]*footer/m.exec(body);
      return {
        body:
          footer && activeFile !== "footer"
            ? `${body.slice(0, footer.index)}${tag}\n\n${body.slice(footer.index)}`
            : `${body.trimEnd()}\n\n${tag}\n`.trimStart(),
      };
    });
    setActiveFile("body");
  };

  return (
    <section
      aria-label="Template"
      className="overflow-hidden rounded-lg bg-white shadow-md dark:bg-gray-800"
    >
      <div className="flex items-center gap-3 bg-slate-800 px-4 py-2.5 dark:bg-slate-600">
        <Code className="h-5 w-5 shrink-0 text-slate-300" aria-hidden="true" />
        <div className="flex flex-1 flex-wrap items-center gap-1.5">
          {["body", ...partialNames].map((file) => (
            <BarButton
              key={file}
              active={file === activeFile}
              aria-pressed={file === activeFile}
              onClick={() => setActiveFile(file)}
            >
              {file === "body" ? "Body" : file}
              {error?.file === file && (
                <span
                  className="h-2 w-2 rounded-full bg-red-400"
                  role="img"
                  aria-label="has an error"
                />
              )}
            </BarButton>
          ))}
          <BarButton onClick={addPartial} title="Add a partial" aria-label="Add a partial">
            <Plus className="h-4 w-4" />
          </BarButton>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-2 py-1 dark:border-slate-700 dark:bg-slate-800">
        <ToolButton onClick={() => editor.current?.format()} title="Format (Shift+Alt+F)">
          <Wand2 className="h-3.5 w-3.5" /> Format
        </ToolButton>
        <ToolButton
          onClick={() => downloadFile(`${activeFile}.ejs`, source, "text/plain")}
        >
          <Download className="h-3.5 w-3.5" /> .ejs
        </ToolButton>
        {isPartial && (
          <>
            <ToolButton onClick={insertInBody}>
              <CornerDownLeft className="h-3.5 w-3.5" /> Insert in body
            </ToolButton>
            <ToolButton onClick={renamePartial}>
              <Pencil className="h-3.5 w-3.5" /> Rename
            </ToolButton>
            <ToolButton onClick={deletePartial}>
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </ToolButton>
          </>
        )}
      </div>

      <div className="h-[55vh] min-h-[18rem]">
        <CodeEditor
          key={`${template.id}/${activeFile}`}
          ref={editor}
          docKey={`${template.id}/${activeFile}`}
          label={activeFile === "body" ? "Body template" : `${activeFile} partial`}
          value={source}
          onChange={handleChange}
          language="ejs"
          completions={completions}
          error={error?.file === activeFile ? error : null}
          onReady={(handle) => onReady(activeFile, handle)}
        />
      </div>
    </section>
  );
}
