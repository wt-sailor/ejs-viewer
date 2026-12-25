/* global ejs */
// Runs inside a Worker owned by a sandboxed, opaque-origin iframe (see
// renderer.ts). It is loaded as text, with ejs.min.js prepended, so it must stay
// plain script code without imports.
(function () {
  function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function lineAt(text, index) {
    return text.slice(0, index).split("\n").length;
  }

  function toError(value) {
    return value instanceof Error ? value : new Error(String(value));
  }

  // EJS gives no line number for compile errors, so look for the usual causes:
  // a tag that is never closed, or an output tag that isn't a valid expression.
  function findCompileErrorLine(template) {
    var tag = /<%([-=_#%]?)([\s\S]*?)(?:[-_]?%>|(?=<%)|$)/g;
    var match;
    while ((match = tag.exec(template))) {
      if (match[1] === "%") continue;
      if (!/%>$/.test(match[0])) return lineAt(template, match.index);
      if (match[1] === "=" || match[1] === "-") {
        try {
          new Function("return (" + match[2] + "\n)");
        } catch (e) {
          return lineAt(template, match.index);
        }
      }
    }
    return null;
  }

  function rethrow(err, _source, file, line) {
    err = toError(err);
    // Keep the innermost location: that is where the mistake is.
    if (!err.where) err.where = { file: file, line: line };
    throw err;
  }

  function createRenderer(partials) {
    return function run(file, template, locals) {
      var fn;
      try {
        fn = ejs.compile(template, { client: true, filename: file });
      } catch (err) {
        err = toError(err);
        err.message = err.message
          .split("\n")[0]
          .replace(/( in \S+)? while compiling ejs$/, "");
        err.where = { file: file, line: findCompileErrorLine(template) };
        throw err;
      }
      function include(path, extra) {
        var name = String(path)
          .split(/[\\/]/)
          .pop()
          .replace(/\.(ejs|html)$/i, "");
        if (!has(partials, name)) {
          throw new Error('There is no partial named "' + name + '"');
        }
        return run(name, partials[name], Object.assign({}, locals, extra));
      }
      return fn(locals, undefined, include, rethrow);
    };
  }

  self.onmessage = function (event) {
    var job = event.data;
    try {
      var run = createRenderer(job.partials);
      self.postMessage({
        id: job.id,
        ok: true,
        html: run("body", job.body, job.data),
        subject: run("subject", job.subject, job.data),
      });
    } catch (err) {
      err = toError(err);
      var where = err.where || { file: "body", line: null };
      self.postMessage({
        id: job.id,
        ok: false,
        file: where.file,
        line: where.line,
        message: err.message,
      });
    }
  };
})();
