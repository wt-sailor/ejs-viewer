/** The formatter is only downloaded when it is first used. */
export async function formatCode(source: string, language: "ejs" | "json") {
  const { default: beautify } = await import("js-beautify");
  return language === "json"
    ? beautify.js(source, { indent_size: 2 })
    : beautify.html(source, {
        indent_size: 2,
        max_preserve_newlines: 2,
        preserve_newlines: true,
        wrap_line_length: 0,
        indent_inner_html: false,
      });
}
