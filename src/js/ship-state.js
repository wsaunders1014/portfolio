// Per-frame ship variables live on the ship's own wrapper, so each update
// restyles only the ship rather than every element that inherits from :root.
export const shipStyle = document.querySelector('.ship-companion').style;
// Screen position for other modules (the starfield), without reading CSS back.
export const shipScreen = { x: innerWidth / 2, y: innerHeight / 2 };
