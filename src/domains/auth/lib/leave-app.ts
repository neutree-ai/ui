/**
 * Sends the browser to a page outside the app. `window.location` cannot be
 * stubbed in jsdom, so tests mock this module instead.
 */
export function leaveApp(url: string) {
  window.location.assign(url);
}
