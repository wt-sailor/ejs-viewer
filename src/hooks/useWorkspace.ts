import { useCallback, useEffect, useRef, useState } from "react";
import {
  loadWorkspace,
  parseWorkspace,
  saveWorkspace,
  Template,
  WORKSPACE_KEY,
} from "../lib/workspace";

export type SaveStatus = "saved" | "saving" | "failed";

const SAVE_DELAY_MS = 400;

/** The workspace, saved to this browser shortly after every change. */
export function useWorkspace() {
  const [workspace, setWorkspace] = useState(loadWorkspace);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const latest = useRef(workspace);
  const stored = useRef(workspace);

  const flush = useCallback(() => {
    if (stored.current === latest.current) return true;
    const saved = saveWorkspace(latest.current);
    if (saved) stored.current = latest.current;
    setStatus(saved ? "saved" : "failed");
    return saved;
  }, []);

  useEffect(() => {
    latest.current = workspace;
    if (stored.current === workspace) return;
    setStatus("saving");
    const timer = setTimeout(flush, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [workspace, flush]);

  useEffect(() => {
    // Pick up changes from other tabs, so that this one doesn't overwrite them.
    const onStorage = (event: StorageEvent) => {
      if (event.key !== WORKSPACE_KEY || !event.newValue) return;
      if (stored.current !== latest.current) return;
      const next = parseWorkspace(event.newValue);
      if (!next) return;
      // Stay on the template that is open here, if it still exists.
      const { activeId } = latest.current;
      if (next.templates.some((t) => t.id === activeId)) {
        next.activeId = activeId;
      }
      latest.current = next;
      stored.current = next;
      setWorkspace(next);
    };
    const onHide = () => flush();
    window.addEventListener("storage", onStorage);
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pagehide", onHide);
    };
  }, [flush]);

  const active =
    workspace.templates.find((t) => t.id === workspace.activeId) ??
    workspace.templates[0];

  const updateActive = useCallback(
    (change: Partial<Template> | ((template: Template) => Partial<Template>)) =>
      setWorkspace((current) => ({
        ...current,
        templates: current.templates.map((t) =>
          t.id === current.activeId
            ? { ...t, ...(typeof change === "function" ? change(t) : change) }
            : t
        ),
      })),
    []
  );

  const addTemplates = useCallback(
    (templates: Template[]) =>
      setWorkspace((current) => ({
        ...current,
        activeId: templates[0].id,
        templates: [...current.templates, ...templates],
      })),
    []
  );

  return {
    workspace,
    active,
    status,
    flush,
    setWorkspace,
    updateActive,
    addTemplates,
  };
}
