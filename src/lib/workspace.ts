import { createTemplate } from "./starters";

export interface DataPreset {
  id: string;
  name: string;
  json: string;
}

export interface Template {
  id: string;
  name: string;
  subject: string;
  body: string;
  partials: Record<string, string>;
  presets: DataPreset[];
  activePresetId: string;
  inlineCss: boolean;
}

export interface Workspace {
  version: 1;
  activeId: string;
  templates: Template[];
}

export const WORKSPACE_KEY = "ejs-viewer-workspace";
export const RECIPIENT_KEY = "ejs-viewer-recipient-email";

const LEGACY_KEYS = {
  header: "ejs-viewer-header",
  footer: "ejs-viewer-footer",
  body: "ejs-viewer-body",
  data: "ejs-viewer-data",
};

const RESERVED_FILES = ["body", "subject", "data"];

// Not crypto.randomUUID: it is unavailable when the app is opened over plain http.
export function createId() {
  return (
    Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
  );
}

export function partialNameError(name: string, taken: string[]) {
  if (!/^[A-Za-z][\w-]*$/.test(name)) {
    return "Start with a letter and use only letters, numbers, - and _";
  }
  if (RESERVED_FILES.includes(name.toLowerCase())) {
    return `"${name}" is reserved`;
  }
  if (taken.includes(name)) return `"${name}" already exists`;
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, fallback: string) {
  return typeof value === "string" ? value : fallback;
}

/** Validates a template from storage, a file or a link. */
export function parseTemplate(value: unknown): Template | null {
  if (!isRecord(value) || typeof value.body !== "string") return null;

  const partials: Record<string, string> = {};
  if (isRecord(value.partials)) {
    for (const [name, source] of Object.entries(value.partials)) {
      if (typeof source === "string" && !partialNameError(name, [])) {
        partials[name] = source;
      }
    }
  }

  const presets = (Array.isArray(value.presets) ? value.presets : [])
    .filter(isRecord)
    .filter((preset) => typeof preset.json === "string")
    .map((preset) => ({
      id: text(preset.id, "") || createId(),
      name: text(preset.name, "") || "Data",
      json: preset.json as string,
    }));
  if (presets.length === 0) {
    presets.push({ id: createId(), name: "Default", json: "{}" });
  }

  const activePresetId = presets.some((p) => p.id === value.activePresetId)
    ? (value.activePresetId as string)
    : presets[0].id;

  return {
    id: text(value.id, "") || createId(),
    name: text(value.name, "").trim() || "Untitled",
    subject: text(value.subject, ""),
    body: value.body,
    partials,
    presets,
    activePresetId,
    inlineCss: value.inlineCss === true,
  };
}

export function createWorkspace(template = createTemplate("welcome")): Workspace {
  return { version: 1, activeId: template.id, templates: [template] };
}

export function parseWorkspace(raw: string): Workspace | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || !Array.isArray(value.templates)) return null;
    const templates = value.templates
      .map(parseTemplate)
      .filter((t): t is Template => t !== null);
    if (templates.length === 0) return null;
    const activeId = templates.some((t) => t.id === value.activeId)
      ? (value.activeId as string)
      : templates[0].id;
    return { version: 1, activeId, templates };
  } catch {
    return null;
  }
}

/** Builds a workspace from what earlier versions of the app saved. */
function migrateLegacy(): Workspace | null {
  const header = localStorage.getItem(LEGACY_KEYS.header);
  const footer = localStorage.getItem(LEGACY_KEYS.footer);
  const body = localStorage.getItem(LEGACY_KEYS.body);
  const data = localStorage.getItem(LEGACY_KEYS.data);
  if (!header && !footer && !body && !data) return null;

  const template = createTemplate("welcome");
  template.name = "My template";
  // The subject every email had. The starter's needs variables this data may lack.
  template.subject = "Email from EJS Template";
  if (header) template.partials.header = header;
  if (footer) template.partials.footer = footer;
  // Earlier versions also inserted `<%= include(...) %>` as HTML; EJS escapes it.
  if (body) template.body = body.replace(/<%=(\s*include\()/g, "<%-$1");
  if (data) {
    template.presets = [{ ...template.presets[0], json: data }];
  }
  return createWorkspace(template);
}

export function loadWorkspace(): Workspace {
  try {
    const raw = localStorage.getItem(WORKSPACE_KEY);
    if (raw) {
      const workspace = parseWorkspace(raw);
      if (workspace) return workspace;
      // Unreadable: keep a copy, because the next autosave overwrites it.
      localStorage.setItem(`${WORKSPACE_KEY}-unreadable`, raw);
    }
    return migrateLegacy() ?? createWorkspace();
  } catch {
    return createWorkspace();
  }
}

export function saveWorkspace(workspace: Workspace): boolean {
  try {
    localStorage.setItem(WORKSPACE_KEY, JSON.stringify(workspace));
    return true;
  } catch {
    return false;
  }
}

export function clearLegacyData() {
  try {
    Object.values(LEGACY_KEYS).forEach((key) => localStorage.removeItem(key));
  } catch {
    // Storage is unavailable, so there is nothing to clear.
  }
}
