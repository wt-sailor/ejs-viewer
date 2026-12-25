import {
  compressToEncodedURIComponent,
  decompressFromEncodedURIComponent,
} from "lz-string";
import { createTemplate } from "./starters";
import { createId, parseTemplate, Template } from "./workspace";

const HASH_PREFIX = "#share=";
const FILE_TYPE = "ejs-viewer";

/** Some chat and mail apps cut off links longer than this. */
export const LONG_LINK = 8000;

/**
 * The template travels in the URL hash, which browsers don't send to the server.
 * Only the selected data preset is included.
 */
export function createShareLink(template: Template) {
  const payload = {
    ...template,
    presets: template.presets.filter((p) => p.id === template.activePresetId),
  };
  const url = new URL(window.location.href);
  url.hash = "";
  return (
    url.href.replace(/#$/, "") +
    HASH_PREFIX +
    compressToEncodedURIComponent(JSON.stringify(payload))
  );
}

/** Returns undefined when the URL holds no share link, null when it is damaged. */
export function readShareLink(hash: string): Template | null | undefined {
  if (!hash.startsWith(HASH_PREFIX)) return undefined;
  try {
    const json = decompressFromEncodedURIComponent(
      hash.slice(HASH_PREFIX.length)
    );
    const template = parseTemplate(JSON.parse(json));
    return template && { ...template, id: createId() };
  } catch {
    return null;
  }
}

export function exportTemplates(templates: Template[]) {
  return JSON.stringify({ type: FILE_TYPE, version: 1, templates }, null, 2);
}

/**
 * Reads an exported .json file, or an .ejs/.html file as the body of a new
 * template. `partials` are copied into the latter so that its includes resolve.
 */
export function importTemplates(
  fileName: string,
  content: string,
  partials: Record<string, string>
): Template[] {
  if (!/\.json$/i.test(fileName)) {
    const template = createTemplate("blank");
    return [
      {
        ...template,
        name: fileName.replace(/\.(ejs|html?)$/i, ""),
        body: content,
        partials: { ...partials },
      },
    ];
  }
  try {
    const value = JSON.parse(content);
    if (value?.type !== FILE_TYPE || !Array.isArray(value.templates)) return [];
    return value.templates
      .map(parseTemplate)
      .filter((t: Template | null): t is Template => t !== null)
      .map((t: Template) => ({ ...t, id: createId() }));
  } catch {
    return [];
  }
}
