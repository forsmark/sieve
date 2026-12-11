/**
 * Runs sieve as the home-screen web app of an iPhone: iOS sets `navigator.standalone` to true there, and
 * the phone has touch points.
 *
 * jsdom has neither, so without a call sieve runs in a browser tab.
 * The setup file calls `resetHomeScreenApp()` after each test.
 */
export function mockHomeScreenApp(): void {
  Object.defineProperty(navigator, 'standalone', { configurable: true, value: true });
  Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 5 });
}

/** A Safari web app in the Dock of a Mac: `navigator.standalone` may be true, but the Mac has no touch points. */
export function mockMacWebApp(): void {
  Object.defineProperty(navigator, 'standalone', { configurable: true, value: true });
  Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 0 });
}

/** Back to a browser tab. */
export function resetHomeScreenApp(): void {
  Reflect.deleteProperty(navigator, 'standalone');
  Reflect.deleteProperty(navigator, 'maxTouchPoints');
}
