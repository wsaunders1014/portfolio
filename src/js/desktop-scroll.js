// The browser owns wheel and trackpad scrolling of the route, so mouse wheels
// get native smooth scrolling and trackpads keep their momentum. Flight code
// moves the camera only through moveCamera(); any other scroll is the user's.
//
// A big two-finger swipe instead asks for the next station, like the menu.
// It is recognised while the fingers are still moving; onSwipe(direction)
// starts the flight, and the route stops taking user scrolling (overflow
// hidden; no event is cancelled) while that swipe's momentum plays out.
// Momentum never reverses, so any movement the other way is a new gesture:
// it releases the lock at once, and can itself be a swipe back.
export function watchDesktopScroll(route, { isDesktop, onUserScroll, onSwipe = () => false, lockClass = 'swipe-flight' }) {
  let expected = route.scrollLeft;
  let lockDirection = 0;
  let quietTimer = 0;
  const swipe = createSwipeTracker();
  route.addEventListener('wheel', event => {
    if (!isDesktop() || event.ctrlKey) return;
    clearTimeout(quietTimer);
    quietTimer = setTimeout(unlock, SWIPE_QUIET);
    const scale = event.deltaMode === 1 ? 40 : event.deltaMode === 2 ? route.clientWidth : 1;
    const dx = event.deltaX * scale;
    if (lockDirection && Math.sign(dx) === -lockDirection) unlock();
    const direction = swipe.sample(event.timeStamp, dx, event.deltaY * scale);
    if (direction && onSwipe(direction)) {
      lockDirection = direction;
      route.classList.add(lockClass);
    }
  }, { passive: true });
  function unlock() {
    swipe.reset();
    if (!lockDirection) return;
    lockDirection = 0;
    route.classList.remove(lockClass);
    expected = route.scrollLeft;
  }
  route.addEventListener('scroll', () => {
    const left = route.scrollLeft;
    const userScroll = isDesktop() && !lockDirection && Math.abs(left - expected) >= 1;
    expected = left;
    if (userScroll) onUserScroll();
  }, { passive: true });
  return {
    moveCamera(left) {
      route.scrollLeft = left;
      expected = route.scrollLeft;
    },
    // After an instant jump the flight code made itself (such as a section link).
    syncCamera() { expected = route.scrollLeft; }
  };
}

const SWIPE_QUIET = 150;

// Watches wheel input and reports +1/-1 the moment it becomes a big
// horizontal swipe: fast over the last few events, dense (a trackpad reports
// every frame; mouse-wheel notches arrive too far apart), and clearly
// sideways. Measured on a MacBook trackpad, big swipes peak at 10-15 px/ms
// and ordinary scrolling near 1. After reporting, it stays quiet until the
// motion slows (momentum decaying) or reverses, so a fresh swipe in the
// same direction during the flight is reported again.
export function createSwipeTracker({ minVelocity = 4, rearmVelocity = 2, minTravel = 40, span = 60, minEvents = 4, maxInterval = 20 } = {}) {
  let samples = [];
  let travelX = 0;
  let travelY = 0;
  let fired = 0;
  function reset() {
    samples = [];
    travelX = travelY = 0;
    fired = 0;
  }
  return {
    sample(time, dx, dy) {
      if (dx && Math.sign(dx) !== Math.sign(travelX) && travelX) reset();
      travelX += dx;
      travelY += Math.abs(dy);
      samples.push({ time, dx });
      samples = samples.filter(item => time - item.time <= span);
      if (samples.length < minEvents) return 0;
      const elapsed = time - samples[0].time;
      if (elapsed <= 0 || elapsed / (samples.length - 1) > maxInterval) return 0;
      const velocity = Math.abs(samples.slice(1).reduce((sum, item) => sum + item.dx, 0)) / elapsed;
      if (fired) {
        if (velocity < rearmVelocity) fired = 0;
        return 0;
      }
      if (velocity < minVelocity || Math.abs(travelX) < minTravel || Math.abs(travelX) < travelY * 2) return 0;
      fired = Math.sign(travelX);
      return fired;
    },
    reset
  };
}
