const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function load() {
  const context = vm.createContext({ setTimeout, clearTimeout });
  vm.runInContext(fs.readFileSync('src/js/desktop-scroll.js', 'utf8').replaceAll('export ', ''), context);
  return context;
}

function gesture(tracker, { interval = 16, deltas, dy = 0 }) {
  return deltas.map((dx, index) => tracker.sample(index * interval, dx, dy));
}

function setup({ onSwipe } = {}) {
  const handlers = {};
  const classes = new Set();
  let user = 0;
  let desktop = true;
  const route = { scrollLeft: 100, clientWidth: 1000,
    classList: { add: name => classes.add(name), remove: name => classes.delete(name) }, addEventListener(type, fn, options) {
    assert.equal(options.passive, true);
    handlers[type] = fn;
  } };
  const context = load();
  const camera = context.watchDesktopScroll(route, { isDesktop: () => desktop, onUserScroll: () => user++, onSwipe });
  return { route, camera, classes,
    wheel(timeStamp, deltaX, deltaY = 0) { handlers.wheel({ timeStamp, deltaX, deltaY, deltaMode: 0 }); }, scroll(left) { if (left !== undefined) route.scrollLeft = left; handlers.scroll(); },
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

test('a big horizontal swipe is reported mid-gesture, once', () => {
  const tracker = load().createSwipeTracker();
  const results = gesture(tracker, { deltas: [20, 60, 100, 120, 120, 100, 80, 60] });
  assert.equal(results.filter(Boolean).length, 1);
  assert.ok(results.indexOf(1) <= 4);
});

test('momentum decay re-arms, so a fresh swipe the same way is reported again', () => {
  const tracker = load().createSwipeTracker();
  const first = gesture(tracker, { deltas: [60, 120, 160, 160, 120, 60, 30, 15, 10, 8] });
  const again = [100, 160, 200, 200].map((dx, i) => tracker.sample(200 + i * 16, dx, 0));
  assert.equal(first.filter(Boolean).length, 1);
  assert.ok(again.includes(1));
});

test('a swipe back is reported straight away, even during momentum', () => {
  const tracker = load().createSwipeTracker();
  gesture(tracker, { deltas: [60, 120, 160, 160, 120, 100] });
  const back = [-40, -120, -160, -160, -160].map((dx, i) => tracker.sample(200 + i * 16, dx, 0));
  assert.ok(back.includes(-1));
});

test('slow scrolling, short flicks, vertical swipes and mouse-wheel notches are not swipes', () => {
  const make = () => load().createSwipeTracker();
  const none = results => results.every(result => result === 0);
  assert.ok(none(gesture(make(), { deltas: Array(120).fill(16) })));
  assert.ok(none(gesture(make(), { deltas: [10, 20, 10] })));
  assert.ok(none(gesture(make(), { deltas: [20, 60, 100, 120, 120, 100], dy: 150 })));
  assert.ok(none(gesture(make(), { interval: 35, deltas: Array(12).fill(120) })));
});

test('a handled swipe holds off its own momentum until the stream goes quiet', async () => {
  const s = setup({ onSwipe: () => true });
  [20, 60, 100, 120, 120].forEach((dx, index) => s.wheel(index * 16, dx));
  assert.ok(s.classes.has('swipe-flight'));
  s.wheel(100, 40);
  s.scroll(900);
  assert.equal(s.user(), 0);
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.ok(!s.classes.has('swipe-flight'));
  s.scroll(1000);
  assert.equal(s.user(), 1);
});

test('scrolling the other way releases the lock at once', () => {
  const s = setup({ onSwipe: () => true });
  [20, 60, 100, 120, 120].forEach((dx, index) => s.wheel(index * 16, dx));
  assert.ok(s.classes.has('swipe-flight'));
  s.wheel(100, -5);
  assert.ok(!s.classes.has('swipe-flight'));
  s.scroll(80);
  assert.equal(s.user(), 1);
});
