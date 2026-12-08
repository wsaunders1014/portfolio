// The browser owns wheel and trackpad scrolling of the route, so mouse wheels
// get native smooth scrolling and trackpads keep their momentum. Flight code
// moves the camera only through moveCamera(); any other scroll is the user's.
export function watchDesktopScroll(route, { isDesktop, onUserScroll }) {
  let expected = route.scrollLeft;
  route.addEventListener('scroll', () => {
    const left = route.scrollLeft;
    const userScroll = isDesktop() && Math.abs(left - expected) >= 1;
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
