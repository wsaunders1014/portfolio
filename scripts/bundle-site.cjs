const esbuild = require('esbuild');

// Production pages load one bundle instead of each module script, so HTTP/1.1
// does not wait for a second request wave of imported modules. The dev server
// keeps the separate modules for readable debugging.
const pages = ['index.html', 'mobile-flight.html'];
const bundlePath = 'js/app.js';
const pageScript = /^[ \t]*<script (?:type="module"|defer) src="(js\/[\w-]+\.js)"><\/script>\n/gm;

function pageScripts(html) {
  return [...html.matchAll(pageScript)].map(match => match[1]);
}

// Replace the page's script tags with one module script where the first stood.
// Module and defer scripts both run in document order after parsing, so the
// bundle imports them in that order.
function bundlePage(html) {
  let first = true;
  return html.replace(pageScript, line => {
    if (!first) return '';
    first = false;
    return line.replace(/<script [^>]*><\/script>/, `<script type="module" src="${bundlePath}"></script>`);
  });
}

function bundleSite(source, scripts) {
  const result = esbuild.buildSync({
    stdin: {
      contents: scripts.map(script => `import './${script}';`).join('\n'),
      resolveDir: source,
      sourcefile: bundlePath
    },
    bundle: true,
    format: 'esm',
    minify: true,
    legalComments: 'inline',
    write: false
  });
  return Buffer.from(result.outputFiles[0].contents);
}

// Every bundled page must load the same scripts, since they share one bundle.
function siteScripts(readPage) {
  const [first, ...rest] = pages.map(page => pageScripts(readPage(page)));
  for (const scripts of rest) {
    if (scripts.join() !== first.join()) throw new Error(`Bundled pages load different scripts: ${pages.join(', ')}`);
  }
  if (!first.length) throw new Error('No page scripts found to bundle');
  return first;
}

module.exports = { pages, bundlePath, pageScripts, bundlePage, bundleSite, siteScripts };
