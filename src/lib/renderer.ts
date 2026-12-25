import ejsSource from "ejs/ejs.min.js?raw";
import workerSource from "./sandbox.worker.js?raw";

/**
 * EJS templates are JavaScript, and templates can arrive through share links and
 * imported files. They therefore never run in this page: a sandboxed iframe
 * without `allow-same-origin` gives them an origin with no access to our storage,
 * DOM or cookies, and a worker inside it lets us stop templates that never end.
 */
const TIMEOUT_MS = 3000;

export interface RenderJob {
  body: string;
  subject: string;
  partials: Record<string, string>;
  data: Record<string, unknown>;
}

export type RenderResult =
  | { ok: true; html: string; subject: string }
  | { ok: false; file: string; line: number | null; message: string };

function inlineString(source: string) {
  // `<` is escaped so the source can't close the surrounding <script>.
  return JSON.stringify(source).replace(/</g, "\\u003c");
}

function hostDocument() {
  return `<script>
    const url = URL.createObjectURL(new Blob([${inlineString(ejsSource)}, "\\n", ${inlineString(workerSource)}], { type: "text/javascript" }));
    let worker = null, timer = 0, current = null;
    function finish(result) {
      clearTimeout(timer);
      current = null;
      parent.postMessage(result, "*");
    }
    function fail(id, message) {
      worker.terminate();
      worker = null;
      finish({ id, ok: false, file: "body", line: null, message });
    }
    onmessage = (event) => {
      if (event.source !== parent) return;
      const job = event.data;
      if (current !== null) { worker.terminate(); worker = null; clearTimeout(timer); }
      current = job.id;
      if (!worker) {
        worker = new Worker(url);
        worker.onmessage = (e) => { if (e.data && e.data.id === current) finish(e.data); };
        worker.onerror = (e) => fail(current, e.message || "The template could not be rendered");
      }
      timer = setTimeout(() => fail(job.id, "Rendering took longer than ${TIMEOUT_MS / 1000} seconds. Check for a loop that never ends."), ${TIMEOUT_MS});
      worker.postMessage(job);
    };
  </script>`;
}

let host: Promise<Window> | null = null;
let nextId = 1;
let pending: { id: number; resolve: (r: RenderResult | null) => void } | null =
  null;

function getHost(): Promise<Window> {
  host ??= new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    frame.style.display = "none";
    frame.title = "Template sandbox";
    frame.srcdoc = hostDocument();
    frame.onload = () => resolve(frame.contentWindow!);
    window.addEventListener("message", (event) => {
      if (event.source !== frame.contentWindow) return;
      const result = event.data;
      if (!pending || result?.id !== pending.id) return;
      const { resolve: done } = pending;
      pending = null;
      done(
        result.ok
          ? {
              ok: true,
              html: String(result.html),
              subject: String(result.subject),
            }
          : {
              ok: false,
              file: String(result.file),
              line: typeof result.line === "number" ? result.line : null,
              message: String(result.message),
            }
      );
    });
    document.body.appendChild(frame);
  });
  return host;
}

/** Renders a template. Resolves to null if a newer call replaced this one. */
export async function renderTemplate(
  job: RenderJob
): Promise<RenderResult | null> {
  const id = nextId++;
  pending?.resolve(null);
  const result = new Promise<RenderResult | null>((resolve) => {
    pending = { id, resolve };
  });
  const target = await getHost();
  // Only the latest job is worth starting.
  if (pending?.id === id) target.postMessage({ ...job, id }, "*");
  return result;
}
