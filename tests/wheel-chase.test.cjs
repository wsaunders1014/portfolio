const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync('src/js/wheel-chase.js', 'utf8');
const modulePromise = import(`data:text/javascript,${encodeURIComponent(source)}`);

test('ship initially lags, catches center smoothly, and does not overshoot a fixed target', async () => {
  const { chaseWheelTarget } = await modulePromise;
  let position = 500, velocity = 0;
  for (let i = 0; i < 240; i++) {
    const next = chaseWheelTarget(position, velocity, 800, 1 / 60);
    assert.ok(next.position >= position && next.position <= 800);
    position = next.position; velocity = next.velocity;
    if (i === 0) assert.ok(position < 505);
  }
  assert.ok(Math.abs(position - 800) < .01);
  assert.ok(Math.abs(velocity) < .01);
});

test('retargeting preserves world position and momentum in either direction', async () => {
  const { chaseWheelTarget } = await modulePromise;
  for (const sign of [-1, 1]) {
    const first = chaseWheelTarget(500, 0, 500 + sign * 300, .1);
    const next = chaseWheelTarget(first.position, first.velocity, 500 + sign * 600, .016);
    assert.ok(sign * (next.position - first.position) > 0);
    assert.ok(Math.abs(next.velocity) > Math.abs(first.velocity));
  }
});

test('spring motion is consistent across frame rates', async () => {
  const { chaseWheelTarget } = await modulePromise;
  const run = fps => {
    let state = { position: 0, velocity: 0 };
    for (let i = 0; i < fps; i++) state = chaseWheelTarget(state.position, state.velocity, 600, 1 / fps);
    return state.position;
  };
  assert.ok(Math.abs(run(30) - run(144)) < .0001);
});

test('mouse handoff keeps camera still until the ship crosses center, then follows', async () => {
  const { followCenteredShip } = await modulePromise;
  assert.equal(followCenteredShip(400, 800, 750, 1000, 3000), 400);
  assert.equal(followCenteredShip(400, 950, 800, 1000, 3000), 450);
  assert.equal(followCenteredShip(400, 1000, 1100, 1000, 3000), 400);
  assert.equal(followCenteredShip(400, 850, 1000, 1000, 3000), 350);
  assert.equal(followCenteredShip(400, 750, 800, 1000, 3000), 350);
  assert.equal(followCenteredShip(400, 1100, 1000, 1000, 3000), 500);
  assert.equal(followCenteredShip(0, 200, 250, 1000, 3000), 0);
  assert.equal(followCenteredShip(2900, 4000, 3900, 1000, 3000), 3000);
});

test('wheel reversal is detected only when the target is well behind the nose', async () => {
  const { targetBehind } = await modulePromise;
  assert.equal(targetBehind({ x: 500, y: 300 }, 0, { x: 300, y: 300 }), true);
  assert.equal(targetBehind({ x: 500, y: 300 }, 0, { x: 700, y: 300 }), false);
  assert.equal(targetBehind({ x: 500, y: 300 }, 0, { x: 480, y: 300 }), false);
  assert.equal(targetBehind({ x: 500, y: 300 }, Math.PI, { x: 700, y: 300 }), true);
});

test('a target straight behind turns toward the vertical middle', async () => {
  const { wheelTurnSide } = await modulePromise;
  // Nose right, below middle: turn up (counter-clockwise on screen).
  assert.equal(wheelTurnSide({ x: 500, y: 400 }, 0, { x: 200, y: 400 }, 300), -1);
  assert.equal(wheelTurnSide({ x: 500, y: 200 }, 0, { x: 200, y: 200 }, 300), 1);
  // Nose left, below middle: clockwise rotation lifts the nose.
  assert.equal(wheelTurnSide({ x: 500, y: 400 }, Math.PI, { x: 800, y: 400 }, 300), 1);
  // A clearly offset target picks its own side.
  assert.equal(wheelTurnSide({ x: 500, y: 200 }, 0, { x: 300, y: 600 }, 300), 1);
});

test('reversal turn keeps momentum on a smooth arc and ends facing the target', async () => {
  const { stepWheelTurn } = await modulePromise;
  const target = { x: 200, y: 300 };
  let ship = { x: 500, y: 300, heading: 0, speed: 600 };
  let maxStep = 0;
  let maxX = ship.x;
  let frames = 0;
  for (; frames < 300; frames++) {
    const next = stepWheelTurn(ship, target, -1, 1 / 60);
    if (next.done) break;
    maxStep = Math.max(maxStep, Math.abs(next.heading - ship.heading));
    maxX = Math.max(maxX, next.x);
    ship = next;
  }
  assert.ok(frames > 20 && frames < 120, `turn took ${frames} frames`);
  // Carries forward through the turn instead of pivoting in place.
  assert.ok(maxX > 540);
  assert.ok(maxStep < .1);
  assert.ok(ship.speed > 300);
  const bearing = Math.atan2(target.y - ship.y, target.x - ship.x);
  assert.ok(Math.abs(Math.atan2(Math.sin(bearing - ship.heading), Math.cos(bearing - ship.heading))) < .1);
});

test('reversal turn ends when the target swaps to the other side', async () => {
  const { stepWheelTurn } = await modulePromise;
  // Turning clockwise, but the target is now just counter-clockwise of the nose.
  const next = stepWheelTurn({ x: 500, y: 300, heading: 0, speed: 300 }, { x: 700, y: 200 }, 1, 1 / 60);
  assert.equal(next.done, true);
});
