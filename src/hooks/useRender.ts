import { useEffect, useState } from "react";
import { renderTemplate } from "../lib/renderer";
import { missingVariable, parseData } from "../lib/templateData";
import type { Template } from "../lib/workspace";

export interface RenderError {
  /** "body", "subject", "data" or the name of a partial. */
  file: string;
  line: number | null;
  message: string;
  /** The variable to add to the data, when that is what went wrong. */
  missing: string | null;
}

interface RenderState {
  templateId: string;
  html: string;
  subject: string;
  error: RenderError | null;
}

const RENDER_DELAY_MS = 300;

/** Renders as you type. After an error, the last good output is kept. */
export function useRender(template: Template) {
  const { id, body, subject, partials, presets, activePresetId } = template;
  const json = presets.find((p) => p.id === activePresetId)?.json ?? "{}";
  const [state, setState] = useState<RenderState | null>(null);

  useEffect(() => {
    let cancelled = false;

    const fail = (error: RenderError) =>
      setState((last) => ({
        templateId: id,
        html: last?.templateId === id ? last.html : "",
        subject: last?.templateId === id ? last.subject : "",
        error,
      }));

    const timer = setTimeout(async () => {
      const parsed = parseData(json);
      if (!parsed.ok) {
        fail({
          file: "data",
          line: parsed.line,
          message: parsed.message,
          missing: null,
        });
        return;
      }
      const result = await renderTemplate({
        body,
        subject,
        partials,
        data: parsed.data,
      });
      if (cancelled || !result) return;
      if (result.ok) {
        setState({
          templateId: id,
          html: result.html,
          subject: result.subject.replace(/\s+/g, " ").trim(),
          error: null,
        });
      } else {
        const { file, line, message } = result;
        fail({ file, line, message, missing: missingVariable(message) });
      }
    }, RENDER_DELAY_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id, body, subject, partials, json]);

  const current = state?.templateId === id ? state : null;
  return {
    html: current?.html ?? "",
    subject: current?.subject ?? "",
    error: current?.error ?? null,
  };
}

/** Copies <style> rules into style attributes when `enabled`. */
export function useInlinedCss(html: string, enabled: boolean) {
  const [result, setResult] = useState({ source: "", html: "", failed: false });

  useEffect(() => {
    if (!enabled || !html) return;
    let cancelled = false;
    import("juice")
      .then(({ default: juice }) => juice(html))
      .then((inlined) => {
        if (!cancelled) setResult({ source: html, html: inlined, failed: false });
      })
      .catch(() => {
        if (!cancelled) setResult({ source: html, html, failed: true });
      });
    return () => {
      cancelled = true;
    };
  }, [html, enabled]);

  if (!enabled) return { html, ready: true, failed: false };
  // While the new version is being prepared, keep showing the previous one.
  return {
    html: result.html || html,
    ready: !html || result.source === html,
    failed: result.source === html && result.failed,
  };
}
