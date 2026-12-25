import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast, { Toaster } from "react-hot-toast";
import type { CodeEditorHandle } from "./components/CodeEditor";
import DataPanel from "./components/DataPanel";
import { EmailSender } from "./components/EmailSender";
import FilePanel from "./components/FilePanel";
import { Header } from "./components/Header";
import Preview from "./components/Preview";
import { SiteFooter } from "./components/SiteFooter";
import { TemplateMenu } from "./components/TemplateMenu";
import { useDialog } from "./context/DialogContext";
import { useTheme } from "./context/ThemeContext";
import { useInlinedCss, useRender } from "./hooks/useRender";
import { useWorkspace } from "./hooks/useWorkspace";
import { copyText, downloadFile, toFileName } from "./lib/browser";
import { createTemplate, StarterId } from "./lib/starters";
import { addVariable, parseData } from "./lib/templateData";
import {
  createShareLink,
  exportTemplates,
  importTemplates,
  LONG_LINK,
  readShareLink,
} from "./lib/transfer";
import {
  clearLegacyData,
  createId,
  createWorkspace,
  RECIPIENT_KEY,
  Template,
} from "./lib/workspace";

const SUBJECT_ID = "email-subject";

function App() {
  const dialog = useDialog();
  const { setTheme, setCodeTheme } = useTheme();
  const {
    workspace,
    active,
    status,
    flush,
    setWorkspace,
    updateActive,
    addTemplates,
  } = useWorkspace();
  const [selectedFile, setActiveFile] = useState("body");
  const [resetCount, setResetCount] = useState(0);
  // The partial may not exist in this template, or may have been removed.
  const activeFile = selectedFile in active.partials ? selectedFile : "body";

  const { html, subject, error } = useRender(active);
  const output = useInlinedCss(html, active.inlineCss);

  const preset =
    active.presets.find((p) => p.id === active.activePresetId) ??
    active.presets[0];

  // Keep the last valid data, so that completion works while the JSON is broken.
  const lastData = useRef<Record<string, unknown>>({});
  const data = useMemo(() => {
    const parsed = parseData(preset.json);
    if (parsed.ok) lastData.current = parsed.data;
    return lastData.current;
  }, [preset.json]);

  // Editors by file. A file that isn't open yet runs `whenReady` once it is.
  const editors = useRef<Record<string, CodeEditorHandle>>({});
  const whenReady = useRef<{ file: string; line: number } | null>(null);
  const handleReady = useCallback((file: string, editor: CodeEditorHandle) => {
    editors.current[file] = editor;
    const waiting = whenReady.current;
    if (waiting?.file !== file) return;
    whenReady.current = null;
    // The editor is created during rendering, before it is laid out.
    requestAnimationFrame(() => editors.current[file]?.goToLine(waiting.line));
  }, []);

  const goToError = () => {
    if (!error) return;
    if (error.file === "subject") {
      document.getElementById(SUBJECT_ID)?.focus();
      return;
    }
    const line = error.line ?? 1;
    if (error.file === "data" || error.file === activeFile) {
      editors.current[error.file]?.goToLine(line);
    } else {
      whenReady.current = { file: error.file, line };
      setActiveFile(error.file);
    }
  };

  const handleAddVariable = (name: string) => {
    const sources = [
      active.subject,
      active.body,
      ...Object.values(active.partials),
    ];
    updateActive({
      presets: active.presets.map((p) =>
        p.id === preset.id
          ? { ...p, json: addVariable(p.json, name, sources) }
          : p
      ),
    });
    toast.success(`Added “${name}” to ${preset.name}`);
  };

  // Opens a shared template next to the user's own ones.
  useEffect(() => {
    const openShared = () => {
      const template = readShareLink(window.location.hash);
      if (template === undefined) return;
      history.replaceState(null, "", window.location.pathname);
      if (template) {
        addTemplates([template]);
        toast.success(`Opened the shared template “${template.name}”`);
      } else {
        toast.error("This share link is incomplete or damaged");
      }
    };
    openShared();
    window.addEventListener("hashchange", openShared);
    return () => window.removeEventListener("hashchange", openShared);
  }, [addTemplates]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.shiftKey &&
        !event.altKey &&
        event.key.toLowerCase() === "s"
      ) {
        event.preventDefault();
        if (flush()) {
          toast.success("Saved. Changes also save automatically.", { id: "save" });
        } else {
          toast.error("This browser's storage is full or blocked", { id: "save" });
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [flush]);

  const handleShare = async () => {
    const link = createShareLink(active);
    const confirmed = await dialog({
      title: "Share this template",
      message:
        `Anyone with the link gets a copy of “${active.name}” and its “${preset.name}” data, so check that the data contains nothing private.` +
        (link.length > LONG_LINK
          ? " This link is very long and some apps may cut it off. Exporting a file is safer."
          : ""),
      confirmLabel: "Copy link",
    });
    if (confirmed === null) return;
    if (await copyText(link)) toast.success("Link copied");
    else toast.error("Copying is blocked by the browser");
  };

  const handleImport = async (files: File[]) => {
    const imported: Template[] = [];
    const failed: string[] = [];
    for (const file of files) {
      const templates = importTemplates(
        file.name,
        await file.text(),
        active.partials
      );
      if (templates.length > 0) imported.push(...templates);
      else failed.push(file.name);
    }
    if (imported.length > 0) {
      addTemplates(imported);
      toast.success(
        imported.length === 1
          ? `Imported “${imported[0].name}”`
          : `Imported ${imported.length} templates`
      );
    }
    if (failed.length > 0) {
      toast.error(`Not an EJS Viewer export: ${failed.join(", ")}`);
    }
  };

  const handleExport = (all: boolean) =>
    downloadFile(
      `${all ? "ejs-viewer-templates" : toFileName(active.name)}.json`,
      exportTemplates(all ? workspace.templates : [active]),
      "application/json"
    );

  const handleRename = async () => {
    const name = await dialog({
      title: "Rename template",
      confirmLabel: "Rename",
      input: { label: "Name", value: active.name },
    });
    if (name) updateActive({ name });
  };

  const handleDelete = async () => {
    const confirmed = await dialog({
      title: `Delete “${active.name}”?`,
      message: "The template, its partials and its data are removed from this browser. This can't be undone.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (confirmed === null) return;
    setWorkspace((current) => {
      const templates = current.templates.filter((t) => t.id !== active.id);
      return templates.length > 0
        ? { ...current, templates, activeId: templates[0].id }
        : createWorkspace(createTemplate("blank"));
    });
  };

  const handleReset = async () => {
    const confirmed = await dialog({
      title: "Reset everything?",
      message: `This deletes ${
        workspace.templates.length === 1
          ? "your template"
          : `all ${workspace.templates.length} templates`
      }, the saved recipient and your settings from this browser. This can't be undone. Export first if you want a backup.`,
      confirmLabel: "Delete everything",
      danger: true,
    });
    if (confirmed === null) return;
    clearLegacyData();
    localStorage.removeItem(RECIPIENT_KEY);
    setTheme("system");
    setCodeTheme("system");
    setWorkspace(createWorkspace());
    setActiveFile("body");
    setResetCount((count) => count + 1);
    toast.success("Everything was reset");
  };

  return (
    <>
      <Toaster />
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800">
        <Header
          status={status}
          onShare={handleShare}
          onReset={handleReset}
          templateMenu={
            <TemplateMenu
              templates={workspace.templates}
              active={active}
              onSelect={(activeId) =>
                setWorkspace((current) => ({ ...current, activeId }))
              }
              onCreate={(starter: StarterId) =>
                addTemplates([createTemplate(starter)])
              }
              onRename={handleRename}
              onDuplicate={() =>
                addTemplates([
                  { ...active, id: createId(), name: `${active.name} copy` },
                ])
              }
              onDelete={handleDelete}
              onImport={handleImport}
              onExport={handleExport}
            />
          }
        />
        <main className="container mx-auto px-4 pb-8 pt-4">
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="min-w-0 space-y-4">
              <div className="rounded-lg bg-white p-4 shadow-md dark:bg-gray-800">
                <label
                  htmlFor={SUBJECT_ID}
                  className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Subject
                </label>
                <input
                  id={SUBJECT_ID}
                  value={active.subject}
                  onChange={(event) =>
                    updateActive({ subject: event.target.value })
                  }
                  placeholder="Welcome, <%= name %>!"
                  spellCheck={false}
                  aria-invalid={error?.file === "subject"}
                  className={`w-full rounded-md border bg-white px-3 py-2 font-mono text-sm text-slate-900 dark:bg-slate-700 dark:text-slate-100 ${
                    error?.file === "subject"
                      ? "border-red-500"
                      : "border-slate-300 dark:border-slate-600"
                  }`}
                />
              </div>
              <FilePanel
                template={active}
                updateTemplate={updateActive}
                activeFile={activeFile}
                setActiveFile={setActiveFile}
                data={data}
                error={error}
                onReady={handleReady}
              />
              <DataPanel
                template={active}
                updateTemplate={updateActive}
                error={error}
                onReady={handleReady}
              />
              <EmailSender
                key={resetCount}
                html={output.html}
                subject={subject}
                blocked={!!error || !output.ready}
                hasError={!!error}
              />
            </div>

            <Preview
              name={active.name}
              html={output.html}
              subject={subject}
              error={error}
              inlineCss={active.inlineCss}
              inlineFailed={output.failed}
              setInlineCss={(inlineCss) => updateActive({ inlineCss })}
              onGoToError={goToError}
              onAddVariable={handleAddVariable}
            />
          </div>

          <SiteFooter />
        </main>
      </div>
    </>
  );
}

export default App;
