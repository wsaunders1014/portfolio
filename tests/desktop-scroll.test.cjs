const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function setup() {
  let handler;
  let user = 0;
  let desktop = true;
  const route = { scrollLeft: 100, addEventListener(type, fn, options) {
    assert.equal(type, 'scroll');
    assert.equal(options.passive, true);
    handler = fn;
  } };
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync('src/js/desktop-scroll.js', 'utf8').replace('export ', ''), context);
  const camera = context.watchDesktopScroll(route, { isDesktop: () => desktop, onUserScroll: () => user++ });
  return { route, camera, scroll(left) { if (left !== undefined) route.scrollLeft = left; handler(); },
    user: () => user, mobile() { desktop = false; } };
}

test('native wheel scrolling is reported as user travel', () => {
  const s = setup();
  s.scroll(180);
  s.scroll(260);
  assert.equal(s.user(), 2);
});

test('camera moves made by flight are not mistaken for user scrolling', () => {
  const s = setup();
  s.camera.moveCamera(400);
  s.scroll();
  s.camera.moveCamera(420);
  s.camera.moveCamera(450);
  s.scroll();
  assert.equal(s.user(), 0);
  // The user scrolling after a flight move is still detected.
  s.scroll(600);
  assert.equal(s.user(), 1);
});

test('synced jumps and sub-pixel rounding are ignored', () => {
  const s = setup();
  s.route.scrollLeft = 1500;
  s.camera.syncCamera();
  s.scroll();
  s.scroll(1500.4);
  assert.equal(s.user(), 0);
});

test('mobile layout scrolling never starts desktop catch-up', () => {
  const s = setup();
  s.mobile();
  s.scroll(900);
  assert.equal(s.user(), 0);
});
