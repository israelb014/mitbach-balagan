// Shared helpers for the browser tests: start a static server for dist/ and launch Chromium.
import { existsSync } from 'node:fs';
import { preview } from 'vite';
import { chromium } from 'playwright';

export async function serveDist(port = 4180) {
  // DIST=other-dir tests another build (handy while a long run is serving dist/)
  const server = await preview({ preview: { port, strictPort: false, host: '127.0.0.1' }, build: { outDir: process.env.DIST || 'dist' }, logLevel: 'silent' });
  const url = server.resolvedUrls.local[0];
  return { url, close: () => new Promise((r) => server.httpServer.close(r)) };
}

export async function launch() {
  const opts = { args: ['--autoplay-policy=no-user-gesture-required'] };
  // the cloud sandbox ships its own Chromium; CI installs Playwright's
  if (!process.env.CI && existsSync('/opt/pw-browsers/chromium')) opts.executablePath = '/opt/pw-browsers/chromium';
  return chromium.launch(opts);
}

// Collect console errors and uncaught exceptions of a page.
export function watchErrors(page, list, tag = '') {
  page.on('pageerror', (e) => list.push(`${tag}pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') list.push(`${tag}console: ${m.text()}`); });
}
