export type CheckLevel = "error" | "warning" | "info" | "pass";

export interface Check {
  level: CheckLevel;
  title: string;
  detail: string;
}

const GMAIL_CLIP_BYTES = 102 * 1024;

function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

export function checkEmail(html: string, subject: string): Check[] {
  // DOMParser documents are inert: no scripts run and no images load.
  const doc = new DOMParser().parseFromString(html, "text/html");
  const count = (selector: string) => doc.querySelectorAll(selector).length;
  const checks: Check[] = [];
  const add = (
    failed: boolean,
    level: CheckLevel,
    title: string,
    detail: string,
    passTitle?: string
  ) => {
    if (failed) checks.push({ level, title, detail });
    else if (passTitle) checks.push({ level: "pass", title: passTitle, detail: "" });
  };

  const bytes = new TextEncoder().encode(html).length;
  const size = `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes > GMAIL_CLIP_BYTES) {
    add(true, "error", `Gmail will clip this email (${size})`, "Gmail hides everything after about 102 KB behind a “View entire message” link.");
  } else {
    add(bytes > GMAIL_CLIP_BYTES * 0.8, "warning", `Close to Gmail's size limit (${size})`, "Gmail clips emails at about 102 KB. Tracking links added when sending can push it over.", `Size is ${size}, under Gmail's 102 KB limit`);
  }

  const trimmed = subject.trim();
  add(!trimmed, "error", "The subject is empty", "Add a subject line above the template.");
  if (trimmed) {
    add(trimmed.length > 60, "warning", `Long subject (${trimmed.length} characters)`, "Many inboxes cut subjects off after about 60 characters, and phones sooner.", "Subject length is fine");
  }

  const scripts = count("script");
  add(scripts > 0, "error", `${plural(scripts, "script")} will be removed`, "Email clients don't run JavaScript, and some mark such emails as spam.");

  const stylesheets = count('link[rel~="stylesheet"]');
  add(stylesheets > 0, "error", `${plural(stylesheets, "external stylesheet")} won't load`, "Put the CSS in a <style> tag or in style attributes.");

  const images = doc.querySelectorAll("img").length;
  if (images > 0) {
    const noAlt = count("img:not([alt])");
    add(noAlt > 0, "warning", `${plural(noAlt, "image")} without alt text`, "Many clients block images at first and show the alt text instead. Use alt=\"\" for decoration.", "All images have an alt attribute");
  }

  const isRelative = (value: string | null) =>
    !!value && !/^([a-z][a-z\d+.-]*:|\/\/|#)/i.test(value.trim());
  const relativeUrls =
    [...doc.querySelectorAll("img[src]")].filter((el) => isRelative(el.getAttribute("src"))).length +
    [...doc.querySelectorAll("a[href]")].filter((el) => isRelative(el.getAttribute("href"))).length;
  add(relativeUrls > 0, "error", `${plural(relativeUrls, "relative URL")}`, "Links and images in emails need a full address that starts with https://.");

  const placeholderLinks = [...doc.querySelectorAll("a")].filter((el) => {
    const href = el.getAttribute("href")?.trim();
    return !href || href === "#";
  }).length;
  add(placeholderLinks > 0, "warning", `${plural(placeholderLinks, "link")} without a destination`, "The href is empty or just “#”.");

  const css = [...doc.querySelectorAll("style")].map((el) => el.textContent ?? "").join("\n");
  const rulesOutsideMedia = css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/@[^{;]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "")
    .trim();
  add(rulesOutsideMedia.length > 0, "warning", "Styles in a <style> tag", "Some clients ignore or strip <style> tags. Turn on “Inline CSS” to copy these rules into style attributes.", "Styles are inline");

  const inlineCss = [...doc.querySelectorAll("[style]")].map((el) => el.getAttribute("style")).join(";");
  add(/display\s*:\s*(inline-)?(flex|grid)|position\s*:\s*(absolute|fixed|sticky)/i.test(`${css};${inlineCss}`), "warning", "Flexbox, grid or positioned layout", "Outlook on Windows ignores these. Tables are the reliable choice for layout.");

  add(!/^\s*<!doctype/i.test(html), "info", "No <!DOCTYPE html>", "Without it, some clients use older layout rules.");
  add(!/prefers-color-scheme/i.test(html), "info", "No dark mode styles", "Clients may recolour the email on their own. Use the moon button in the preview to see roughly how.");

  const order: CheckLevel[] = ["error", "warning", "info", "pass"];
  return checks.sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level));
}
