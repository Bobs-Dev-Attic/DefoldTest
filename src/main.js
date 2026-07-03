import { Game } from './game.js';

// ---- HUD / overlay bindings ----
const el = (id) => document.getElementById(id);
const scoreEl = el('score');
const levelEl = el('level');
const birdsEl = el('birds');
const hintEl = el('hint');
const overlay = el('overlay');
const powerbar = el('powerbar');
const powerWrap = el('powerbarWrap');

let hintTimer = null;

const ui = {
  setScore(n) { scoreEl.textContent = n.toLocaleString(); },
  setLevel(n) { levelEl.textContent = n; },
  setBirds(n) {
    birdsEl.innerHTML = '';
    const total = Math.max(n, 0);
    for (let i = 0; i < total; i++) {
      const d = document.createElement('div');
      d.className = 'bird-dot';
      birdsEl.appendChild(d);
    }
    if (total === 0) {
      const d = document.createElement('div');
      d.className = 'bird-dot used';
      birdsEl.appendChild(d);
    }
  },
  hint(text) {
    clearTimeout(hintTimer);
    if (!text) { hintEl.style.opacity = '0'; return; }
    hintEl.textContent = text;
    hintEl.style.opacity = '1';
    hintTimer = setTimeout(() => { hintEl.style.opacity = '0'; }, 4200);
  },
  showPower(v) { powerWrap.classList.toggle('show', v); },
  setPower(f) { powerbar.style.width = `${Math.round(f * 100)}%`; },
  showOverlay({ title, sub, stat, button, onClick }) {
    overlay.querySelector('.card').innerHTML = `
      <h1>${title}</h1>
      <div class="sub">${sub}</div>
      ${stat != null ? `<div class="stat-big">${stat.toLocaleString()}</div><div class="label" style="opacity:.6;font-size:11px;letter-spacing:.12em;text-transform:uppercase">Total Score</div>` : ''}
      <div><button id="overlayBtn">${button}</button></div>`;
    overlay.classList.remove('hidden');
    el('overlayBtn').addEventListener('click', onClick);
  },
  hideOverlay() { overlay.classList.add('hidden'); },
};

// ---- boot ----
const game = new Game(el('app'), ui);
// exposed for debugging in the browser console
window.__game = game;

el('startBtn').addEventListener('click', () => {
  overlay.classList.add('hidden');
  game.start();
});
