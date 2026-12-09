const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const { minifyAsset } = require('./minify-assets.cjs');
const site = require('./bundle-site.cjs');
const name = process.argv[2];
assert.ok(['dist', 'dist-new'].includes(name));
function inventory(directory, prefix = '') {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const relative = prefix + entry.name;
    assert.ok(!entry.isSymbolicLink(), `Symlink in build: ${relative}`);
    if (entry.name === '.DS_Store') return [];
    return entry.isDirectory() ? inventory(path.join(directory, entry.name), relative + '/') : [relative];
  });
}
assert.deepEqual(inventory(path.join(root, name)).sort(), [...inventory(path.join(root, 'src')), 'lab/app.js', site.bundlePath].sort());
for (const page of site.pages) {
  const scripts = site.pageScripts(fs.readFileSync(path.join(root, name, page), 'utf8'));
  assert.deepEqual(scripts, [site.bundlePath], `${page} must load only the site bundle`);
}
for (const relative of inventory(path.join(root, 'src')).filter(file => /\.(js|css)$/i.test(file))) {
  const source = fs.readFileSync(path.join(root, 'src', relative));
  const built = fs.readFileSync(path.join(root, name, relative));
  assert.deepEqual(built, minifyAsset(source, relative), `Asset was not minified: ${relative}`);
}
const htaccess = fs.readFileSync(path.join(root, name, '.htaccess'), 'utf8');
const robots = fs.readFileSync(path.join(root, name, 'robots.txt'), 'utf8');
if (name === 'dist') {
  assert.ok(htaccess.includes('DirectoryIndex index.html index.php'));
  assert.ok(!htaccess.includes('noindex'));
  assert.ok(!robots.includes('Disallow: /\n'));
} else {
  assert.ok(htaccess.includes('noindex'));
  assert.ok(robots.includes('Disallow: /\n'));
}
console.log(`${name}: exact source inventory, minified JS/CSS, compiled lab, bundled site scripts, and indexing settings verified.`);
