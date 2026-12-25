import { useCallback, useRef } from "react";
import { Braces, Copy, Pencil, Trash2, Wand2 } from "lucide-react";
import { useDialog } from "../context/DialogContext";
import type { RenderError } from "../hooks/useRender";
import { createId, Template } from "../lib/workspace";
import CodeEditor, { CodeEditorHandle } from "./CodeEditor";
import { ToolButton } from "./ui";

interface DataPanelProps {
  template: Template;
  updateTemplate: (
    change: Partial<Template> | ((template: Template) => Partial<Template>)
  ) => void;
  error: RenderError | null;
  onReady: (file: string, editor: CodeEditorHandle) => void;
}

export default function DataPanel({
  template,
  updateTemplate,
  error,
  onReady,
}: DataPanelProps) {
  const dialog = useDialog();
  const editor = useRef<CodeEditorHandle>(null);
  const { presets, activePresetId } = template;
  const preset = presets.find((p) => p.id === activePresetId) ?? presets[0];

  const handleChange = useCallback(
    (json: string) =>
      updateTemplate((current) => ({
        presets: current.presets.map((p) =>
          p.id === preset.id ? { ...p, json } : p
        ),
      })),
    [preset.id, updateTemplate]
  );

  const validate = (ignoredId?: string) => (name: string) =>
    presets.some((p) => p.name === name && p.id !== ignoredId)
      ? `"${name}" already exists`
      : null;

  const duplicate = async () => {
    const name = await dialog({
      title: "New data set",
      message: `Starts as a copy of “${preset.name}”. Use data sets to switch between cases such as a new customer and an empty cart.`,
      confirmLabel: "Create",
      input: { label: "Name", value: "", validate: validate() },
    });
    if (!name) return;
    const id = createId();
    updateTemplate((current) => ({
      presets: [...current.presets, { id, name, json: preset.json }],
      activePresetId: id,
    }));
  };

  const rename = async () => {
    const name = await dialog({
      title: "Rename data set",
      confirmLabel: "Rename",
      input: { label: "Name", value: preset.name, validate: validate(preset.id) },
    });
    if (!name) return;
    updateTemplate((current) => ({
      presets: current.presets.map((p) =>
        p.id === preset.id ? { ...p, name } : p
      ),
    }));
  };

  const remove = async () => {
    const confirmed = await dialog({
      title: `Delete “${preset.name}”?`,
      message: "This data set is removed from the template. This can't be undone.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (confirmed === null) return;
    updateTemplate((current) => {
      const rest = current.presets.filter((p) => p.id !== preset.id);
      return { presets: rest, activePresetId: rest[0].id };
    });
  };

  return (
    <section
      aria-label="Template data"
      className="overflow-hidden rounded-lg bg-white shadow-md dark:bg-gray-800"
    >
      <div className="flex items-center justify-between gap-3 bg-slate-800 px-4 py-2.5 dark:bg-slate-600">
        <h2 className="flex items-center gap-2 font-semibold text-white">
          <Braces className="h-5 w-5 text-slate-300" aria-hidden="true" />
          Data
        </h2>
        <select
          aria-label="Data set"
          value={preset.id}
          onChange={(event) =>
            updateTemplate({ activePresetId: event.target.value })
          }
          className="min-w-0 max-w-[14rem] rounded border border-slate-600 bg-slate-700 px-2 py-1 text-sm text-white"
        >
          {presets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-2 py-1 dark:border-slate-700 dark:bg-slate-800">
        <ToolButton onClick={() => editor.current?.format()} title="Format (Shift+Alt+F)">
          <Wand2 className="h-3.5 w-3.5" /> Format
        </ToolButton>
        <ToolButton onClick={duplicate}>
          <Copy className="h-3.5 w-3.5" /> New data set
        </ToolButton>
        <ToolButton onClick={rename}>
          <Pencil className="h-3.5 w-3.5" /> Rename
        </ToolButton>
        <ToolButton onClick={remove} disabled={presets.length === 1}>
          <Trash2 className="h-3.5 w-3.5" /> Delete
        </ToolButton>
      </div>
      <div className="h-56">
        <CodeEditor
          key={preset.id}
          ref={editor}
          docKey={`${template.id}/data/${preset.id}`}
          label="Template data, JSON or JSON5"
          value={preset.json}
          onChange={handleChange}
          language="json"
          error={error?.file === "data" ? error : null}
          onReady={(handle) => onReady("data", handle)}
        />
      </div>
    </section>
  );
}
