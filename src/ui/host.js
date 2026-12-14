/**
 * Host screen: a second window for the laptop, showing the answer and the controls.
 * The projector window shows the game; this one stays on the host's screen.
 */
import { esc } from './dom.js';


export function startHost(root) {
  document.title = 'Host screen · Fourier Guess';
  const opener = window.opener;
  if (!opener) {
    root.innerHTML = `<div class="host"><div class="ans">Host screen</div>
      <p class="meta">Open this from the game: press <kbd>V</kbd> or choose “Open the host screen” in the menu.</p></div>`;
    return;
  }
  const send = (msg) => opener.postMessage(msg, '*');
  root.innerHTML = '<div class="host" id="host"><p class="meta">Connecting to the game…</p></div>';
  const el = root.querySelector('#host');

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.award) send({ type: 'award', playerId: b.dataset.award });
    else if (b.dataset.act) send({ type: 'act', act: b.dataset.act });
  });
  window.addEventListener('keydown', (e) => {
    const map = { ' ': 'next', r: 'reveal', enter: 'round', u: 'undo', p: 'pause' };
    const k = e.key.toLowerCase();
    if (map[k]) {
      e.preventDefault();
      send({ type: 'act', act: map[k] });
    }
  });
  window.addEventListener('message', (e) => {
    if (e.source !== opener || e.data?.type !== 'state') return;
    render(e.data.state);
  });

  function render(s) {
    if (s.phase !== 'playing') {
      el.innerHTML = `<div class="label">No round in progress</div>
        <div class="ans">${s.phase === 'final' ? 'Game over' : 'Setting up'}</div>
        <p class="meta">This window updates by itself when the game starts.</p>`;
      return;
    }
    el.innerHTML = `
      <div class="label">Round ${s.round} of ${s.rounds} · ${esc(s.category)} · only you can see this</div>
      <div class="ans">${esc(s.answer)}</div>
      <div class="meta">Stage ${s.stage} of ${s.stages} · ${s.circles} circles · ${s.revealed ? 'revealed' : `worth ${s.worth} points`}${s.paused ? ' · paused' : ''}</div>
      <div class="label">Who said it first?</div>
      <div class="who">${s.players
        .map((p) => `<button data-award="${esc(p.id)}" class="${p.id === s.winner ? 'won' : ''}" ${s.winner ? 'disabled' : ''}><span>${p.key !== '' ? p.key + '. ' : ''}${esc(p.name)}</span><span>${p.score}</span></button>`)
        .join('')}</div>
      <div class="grid">
        <button data-act="next">More circles</button>
        <button data-act="reveal">Reveal</button>
        <button data-act="round">Next round</button>
        <button data-act="undo">Undo award</button>
        <button data-act="pause">Pause</button>
      </div>
      ${s.nextAnswer ? `<div class="next">Next round: ${esc(s.nextAnswer)}</div>` : ''}`;
  }

  send({ type: 'hello' });
}
