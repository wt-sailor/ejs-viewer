import JSON5 from "json5";

export type DataResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; message: string; line: number | null };

export function parseData(source: string): DataResult {
  try {
    const data: unknown = JSON5.parse(source.trim() || "{}");
    if (typeof data !== "object" || data === null || Array.isArray(data)) {
      return { ok: false, message: "Data must be a JSON object", line: 1 };
    }
    return { ok: true, data: data as Record<string, unknown> };
  } catch (err) {
    const { message, lineNumber } = err as Error & { lineNumber?: number };
    return {
      ok: false,
      message: message.replace(/^JSON5: /, "").replace(/ at \d+:\d+$/, ""),
      line: lineNumber ?? null,
    };
  }
}

/** The variable name in a "foo is not defined" error, if that is what it is. */
export function missingVariable(message: string): string | null {
  const match =
    /^([\w$]+) is not defined$/.exec(message) ??
    /^Can't find variable: ([\w$]+)$/.exec(message); // Safari
  return match ? match[1] : null;
}

/** Picks a placeholder of a type that suits how the templates use the variable. */
function guessValue(name: string, sources: string[]): unknown {
  const code = sources.join("\n");
  const id = name.replace(/\$/g, "\\$&");
  if (
    new RegExp(`\\b${id}\\.(forEach|map|filter|join|length|reduce)\\b`).test(code) ||
    new RegExp(`\\bof\\s+${id}\\b`).test(code)
  ) {
    return [];
  }
  if (new RegExp(`\\b${id}\\.[A-Za-z_$]`).test(code)) return {};
  if (/(url|link|href)$/i.test(name)) return "https://example.com";
  if (/email$/i.test(name)) return "user@example.com";
  return name;
}

/** Adds a variable to the JSON, keeping its comments and formatting if possible. */
export function addVariable(json: string, name: string, sources: string[]) {
  const value = guessValue(name, sources);
  const entry = `  ${JSON.stringify(name)}: ${JSON.stringify(value)}`;
  const end = json.lastIndexOf("}");
  if (end !== -1) {
    const head = json.slice(0, end).trimEnd();
    const comma = /[{,]$/.test(head) ? "" : ",";
    const next = `${head}${comma}\n${entry}\n${json.slice(end)}`;
    const parsed = parseData(next);
    if (parsed.ok && name in parsed.data) return next;
  }
  const parsed = parseData(json);
  return JSON.stringify(
    { ...(parsed.ok ? parsed.data : {}), [name]: value },
    null,
    2
  );
}
