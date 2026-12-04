// Auto-update for every platform:
//  - web (GitHub Pages): service worker + "עדכון זמין" toast
//  - Android (Capacitor): checks the latest GitHub Release, downloads the APK, opens the installer
//  - Desktop (Electron): electron-updater in the main process, Hebrew prompt shown here
import { Capacitor, registerPlugin } from '@capacitor/core';
import { REPO } from './net.js';

export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0';
const AppUpdater = registerPlugin('AppUpdater');

function el(html) {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstChild;
}

function newer(a, b) {
  const pa = String(a).replace(/^v/, '').split('.').map(Number);
  const pb = String(b).replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) > (pb[i] || 0)) return true;
    if ((pa[i] || 0) < (pb[i] || 0)) return false;
  }
  return false;
}

const DL_ICON = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50,12 L50,62 M30,44 L50,64 L70,44" fill="none" stroke="#3b2416" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><path d="M16,70 L16,84 L84,84 L84,70" fill="none" stroke="#3b2416" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function showToast(text, btnText, onClick) {
  document.querySelectorAll('.upd-toast').forEach((n) => n.remove());
  const t = el(`<div class="upd-toast" role="status"><span class="upd-ic">${DL_ICON}</span><span>${text}</span>${btnText ? `<button class="upd-btn">${btnText}</button>` : ''}</div>`);
  document.body.appendChild(t);
  if (btnText) t.querySelector('button').addEventListener('click', () => { onClick(); t.remove(); });
  return t;
}

export function showModal(version, onYes) {
  const m = el(`<div class="upd-modal"><div class="upd-card">
    <div class="upd-ic big">${DL_ICON}</div>
    <h2>עדכון זמין!</h2>
    <p>גרסה חדשה של מטבח בלגן (${version}) מחכה לכם.</p>
    <div class="upd-bar"><i></i></div>
    <div class="upd-actions"><button class="upd-btn yes">לעדכן עכשיו</button><button class="upd-btn no">אחר כך</button></div>
  </div></div>`);
  document.body.appendChild(m);
  m.querySelector('.no').onclick = () => m.remove();
  m.querySelector('.yes').onclick = () => {
    m.querySelector('.upd-actions').style.display = 'none';
    m.querySelector('p').textContent = 'מוריד את העדכון...';
    m.classList.add('loading');
    onYes((pct, msg) => {
      m.querySelector('.upd-bar i').style.width = Math.round(pct) + '%';
      if (msg) m.querySelector('p').textContent = msg;
    }, () => m.remove());
  };
}

async function checkAndroid() {
  try {
    const { App } = await import('@capacitor/app');
    const info = await App.getInfo();
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) return;
    const rel = await res.json();
    const asset = (rel.assets || []).find((a) => a.name.endsWith('.apk'));
    if (!asset || !newer(rel.tag_name, info.version)) return;
    showModal(rel.tag_name.replace(/^v/, ''), async (progress, close) => {
      const sub = await AppUpdater.addListener('progress', (e) => progress(e.percent));
      try {
        await AppUpdater.downloadAndInstall({ url: asset.browser_download_url });
        progress(100, 'מתקין... אשרו את ההתקנה במסך שנפתח');
        setTimeout(close, 6000);
      } catch (err) {
        progress(0, 'ההורדה נכשלה. ננסה שוב בפעם הבאה.');
        setTimeout(close, 3000);
      } finally {
        sub.remove();
      }
    });
  } catch (e) { /* offline: try next launch */ }
}

function initElectron() {
  const n = window.mbNative;
  n.onUpdateAvailable((version) => {
    showModal(version, (progress) => {
      n.onUpdateProgress((pct) => progress(pct));
      n.onUpdateDownloaded(() => { progress(100, 'מתקין ומפעיל מחדש...'); setTimeout(() => n.installUpdate(), 800); });
      n.onUpdateError(() => progress(0, 'ההורדה נכשלה. ננסה שוב בפעם הבאה.'));
      n.downloadUpdate();
    });
  });
  n.checkForUpdates();
}

async function initWeb() {
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  try {
    const { registerSW } = await import('virtual:pwa-register');
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() { showToast('עדכון זמין', 'לעדכן', () => updateSW(true)); },
      onRegisteredSW(url, reg) { if (reg) setInterval(() => reg.update(), 30 * 60 * 1000); },
    });
  } catch (e) { /* no SW in this build */ }
}

export function initUpdater() {
  if (window.mbNative && window.mbNative.isElectron) return initElectron();
  if (Capacitor.isNativePlatform()) return checkAndroid();
  return initWeb();
}
