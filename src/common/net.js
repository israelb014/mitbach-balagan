// Shared networking constants. The host (TV/PC) is the authority; phones only send presses.
export const REPO = 'israelb014/mitbach-balagan';
export const PAGES_URL = 'https://israelb014.github.io/mitbach-balagan/';
export const PEER_PREFIX = 'mitbach-balagan-v1-';
export const PEER_OPTS = {
  debug: 1,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
    ],
  },
};

// Where phones should open the controller. Always the public Pages site, except when
// the game itself is being served from a dev server (so it can be tested locally).
export function controllerURL(code) {
  const { protocol, hostname, pathname, port } = location;
  let base = PAGES_URL;
  if ((protocol === 'http:' || protocol === 'https:') && (port || hostname.endsWith('github.io')) && !isNativeShell()) {
    base = location.origin + pathname.replace(/[^/]*$/, '');
  }
  return `${base}controller.html?room=${code}`;
}

export function isNativeShell() {
  return !!(window.mbNative || (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()));
}
