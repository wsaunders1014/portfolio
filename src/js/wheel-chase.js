// Exact critically damped spring step: frame-rate independent, with momentum
// retained when successive wheel events move the target.
export function chaseWheelTarget(position, velocity, target, dt, response = 4.5) {
  const offset = position - target;
  const impulse = velocity + response * offset;
  const decay = Math.exp(-response * dt);
  return {
    position: target + (offset + impulse * dt) * decay,
    velocity: (velocity - response * impulse * dt) * decay
  };
}

// An offset ship reaches the center before its motion starts moving the camera.
export function followCenteredShip(camera, shipX, previousShipX, viewport, maximum) {
  const centered = shipX - viewport / 2;
  const movement = shipX - previousShipX;
  const offset = previousShipX - camera - viewport / 2;
  // Flying away from center carries the existing camera offset with the ship;
  // it must not snap back to center or let the ship fly out of the viewport.
  const next = offset * movement >= 0 ? camera + movement
    : shipX > previousShipX ? Math.max(camera, centered)
    : shipX < previousShipX ? Math.min(camera, centered) : camera;
  return Math.max(0, Math.min(maximum, next));
}

const tau = Math.PI * 2;

// Wheel travel against the ship's nose needs a real turn, not a spin in place.
export function targetBehind(position, heading, target, minimum = 40) {
  const dx = target.x - position.x;
  const dy = target.y - position.y;
  const gap = Math.hypot(dx, dy);
  return gap > minimum && dx * Math.cos(heading) + dy * Math.sin(heading) < -.25 * gap;
}

// +1 turns the nose clockwise on screen. A target nearly straight behind turns
// toward the vertical middle, so the arc stays inside the route.
export function wheelTurnSide(position, heading, target, middleY) {
  const dx = target.x - position.x;
  const dy = target.y - position.y;
  const cross = Math.cos(heading) * dy - Math.sin(heading) * dx;
  if (Math.abs(cross) > Math.hypot(dx, dy) * .25) return Math.sign(cross);
  return (position.y > middleY ? -1 : 1) * (Math.cos(heading) >= 0 ? 1 : -1);
}

// Fly forward on a fixed-radius arc until the nose points at the target.
export function stepWheelTurn(ship, target, side, dt, { radius = 70, cruise = 360, acceleration = 2400 } = {}) {
  const speed = ship.speed + Math.max(-acceleration * dt, Math.min(acceleration * dt, cruise - ship.speed));
  const bearing = Math.atan2(target.y - ship.y, target.x - ship.x);
  const remaining = ((side * (bearing - ship.heading)) % tau + tau) % tau;
  // Past the far side, the target has swapped sides and the shorter turn is the other way.
  if (remaining < .05 || remaining > Math.PI + .5) return { ...ship, speed, done: true };
  // Above cruise speed the arc widens, so fast entries brake into the turn.
  const step = Math.min(remaining, Math.min(speed, cruise) / radius * dt);
  const middle = ship.heading + side * step / 2;
  return {
    x: ship.x + Math.cos(middle) * speed * dt,
    y: ship.y + Math.sin(middle) * speed * dt,
    heading: ship.heading + side * step,
    speed,
    done: false
  };
}
