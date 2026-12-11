/**
 * Runs sieve as the home-screen web app of an iPhone: iOS sets `navigator.standalone` to true there.
 *
 * jsdom has no `navigator.standalone`, so without a call sieve runs in a browser tab.
 * The setup file calls `resetHomeScreenApp()` after each test.
 */
export function mockHomeScreenApp(): void {
  Object.defineProperty(navigator, 'standalone', { configurable: true, value: true });
}

/** Back to a browser tab. */
export function resetHomeScreenApp(): void {
  Reflect.deleteProperty(navigator, 'standalone');
}
