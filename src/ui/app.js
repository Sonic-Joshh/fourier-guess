/**
 * UI controller: builds the screens, wires buttons and keyboard shortcuts, and saves
 * everything to localStorage after each change so a refresh never loses a game.
 * All game rules live in ../game (pure functions); this file only calls them.
 */
import { CONFIG } from '../config.js';
import { IMAGES, getImage, sortedCoefficients } from '../data/images.js';
import { topCircles } from '../fourier/dft.js';
import { EpicycleRenderer } from '../render/epicycles.js';
import { sfx, setMuted, isMuted } from '../audio/sfx.js';
import * as G from '../game/state.js';
import { pickRounds } from '../game/rounds.js';
import { addPlayer, renamePlayer, removePlayer } from '../game/players.js';
import { pointsForStage, standings } from '../game/scoring.js';
import { load, save, clear } from '../game/storage.js';
import { h, esc } from './dom.js';
import { showHowItWorks } from './howto.js';

const KEY = CONFIG.storageKey;

/** Everything that survives a refresh. */
let store = {
  game: G.initialState(),
  setupPlayers: [],
  settings: {
    speed: CONFIG.speed.default,
    showCircles: true,
    muted: false,
    timerOn: CONFIG.timer.enabledByDefault,
    rounds: CONFIG.roundsPerGame,
  },
};

let root;
let renderer = null;
let rafId = 0;
let lastTime = 0;
let timerLeft = CONFIG.timer.secondsPerStage;
let lastTick = -1;
let screenCleanup = null;
let modalOpen = false;

function persist() {
  save(KEY, store);
}

function restore() {
  const saved = load(KEY);
  if (!saved) return;
  const game = G.validateState(saved.game);
  // drop rounds whose image no longer exists (e.g. images.json was edited)
  if (game && game.rounds.every((id) => getImage(id))) store.game = game;
  if (Array.isArray(saved.setupPlayers)) store.setupPlayers = saved.setupPlayers.filter((p) => p && p.id && p.name);
  if (saved.settings) store.settings = { ...store.settings, ...saved.settings };
}

export function startApp(el) {
  root = el;
  restore();
  setMuted(store.settings.muted);
  window.addEventListener('keydown', onKey);
  window.addEventListener('resize', () => renderer?.resize());
  window.addEventListener('pointerdown', () => sfx.unlock(), { once: true });
  window.addEventListener('keydown', () => sfx.unlock(), { once: true });
  // Never let one bad frame or handler kill the show: log and carry on.
  window.addEventListener('error', (e) => console.error('[fourier-guess]', e.error ?? e.message));
  route();
}

function route() {
  screenCleanup?.();
  screenCleanup = null;
  const { phase } = store.game;
  if (phase === 'playing') showGame();
  else if (phase === 'final') showFinal();
  else showSetup();
}

/* ------------------------------------------------------------------ animation */

function startLoop(onFrame) {
  cancelAnimationFrame(rafId);
  lastTime = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    try {
      onFrame(dt);
    } catch (err) {
      console.error('[fourier-guess] frame error', err);
    }
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);
}

/* ------------------------------------------------------------------ setup screen */

function showSetup() {
  const imagesCount = IMAGES.length;
  const rounds = Math.min(store.settings.rounds, imagesCount);
  root.innerHTML = `
    <canvas class="bg-canvas"></canvas>
    <div class="screen">
      <div class="center-panel">
        <div class="title">
          ${logoSlot()}
          <div>
            <h1>Fourier <span>Guess</span></h1>
            <div class="small">${esc(CONFIG.eventName)} · ${esc(CONFIG.tagline)}</div>
          </div>
        </div>
        <p class="subtitle">Spinning circles draw a hidden picture. Guess it with as few circles as you can.</p>
        <form class="row" id="add-form" autocomplete="off">
          <input type="text" id="name" placeholder="Player name, then Enter" maxlength="24" aria-label="Player name" />
          <button class="primary" type="submit">Add player</button>
        </form>
        <div class="error" id="err"></div>
        <ul class="player-list" id="plist"></ul>
        <div class="row spread">
          <label class="row">Rounds <input type="number" id="rounds" min="1" max="${imagesCount}" value="${rounds}" /></label>
          <label class="row"><input type="checkbox" id="timer" ${store.settings.timerOn ? 'checked' : ''}/> ${CONFIG.timer.secondsPerStage}s timer per stage</label>
          <span class="small">${imagesCount} pictures available</span>
        </div>
        <div class="big-actions">
          <button class="primary" id="start">Start game ▶</button>
          <button id="howto">How it works</button>
        </div>
        <p class="small">Tip: press <kbd>F</kbd> for fullscreen. During the game press <kbd>Esc</kbd> for the menu.</p>
      </div>
    </div>`;

  const bg = new EpicycleRenderer(root.querySelector('.bg-canvas'), { loopSeconds: 14, scale: 0.4 });
  let bgIndex = Math.floor(Math.random() * IMAGES.length);
  const showBg = () => {
    if (!IMAGES.length) return;
    bg.setCoefficients(topCircles(sortedCoefficients(IMAGES[bgIndex % IMAGES.length].id), 120));
    bgIndex++;
  };
  showBg();
  renderer = bg;
  startLoop((dt) => {
    bg.frame(dt);
    if (bg.progress > 1.6) showBg();
  });

  const nameInput = root.querySelector('#name');
  const err = root.querySelector('#err');
  const list = root.querySelector('#plist');

  const renderList = () => {
    list.innerHTML = store.setupPlayers
      .map(
        (p, i) => `<li data-id="${p.id}"><span class="num">${i + 1}</span>
          <input type="text" value="${esc(p.name)}" maxlength="24" aria-label="Rename player ${i + 1}" />
          <button title="Remove" aria-label="Remove ${esc(p.name)}">✕</button></li>`,
      )
      .join('');
  };
  renderList();

  root.querySelector('#add-form').addEventListener('submit', (e) => {
    e.preventDefault();
    try {
      store.setupPlayers = addPlayer(store.setupPlayers, nameInput.value, { max: CONFIG.maxPlayers });
      nameInput.value = '';
      err.textContent = '';
      sfx.click();
      persist();
      renderList();
    } catch (ex) {
      err.textContent = ex.message;
    }
    nameInput.focus();
  });
  list.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const id = btn.closest('li').dataset.id;
    store.setupPlayers = removePlayer(store.setupPlayers, id);
    persist();
    renderList();
  });
  list.addEventListener('change', (e) => {
    const li = e.target.closest('li');
    try {
      store.setupPlayers = renamePlayer(store.setupPlayers, li.dataset.id, e.target.value);
      err.textContent = '';
      persist();
    } catch (ex) {
      err.textContent = ex.message;
    }
    renderList();
  });
  root.querySelector('#rounds').addEventListener('change', (e) => {
    const v = Math.max(1, Math.min(imagesCount, Math.round(Number(e.target.value)) || 1));
    e.target.value = v;
    store.settings.rounds = v;
    persist();
  });
  root.querySelector('#timer').addEventListener('change', (e) => {
    store.settings.timerOn = e.target.checked;
    persist();
  });
  root.querySelector('#howto').addEventListener('click', () => openHowTo());
  root.querySelector('#start').addEventListener('click', () => {
    if (nameInput.value.trim()) root.querySelector('#add-form').requestSubmit();
    if (store.setupPlayers.length < CONFIG.minPlayers) {
      err.textContent = 'Add at least one player first';
      nameInput.focus();
      return;
    }
    newGame();
  });
  nameInput.focus();
}

function newGame() {
  const rounds = pickRounds(IMAGES, store.settings.rounds, { progressive: CONFIG.progressiveDifficulty });
  store.game = G.startGame(store.game, store.setupPlayers, rounds);
  persist();
  route();
}

/* ------------------------------------------------------------------ game screen */

function stagesFor(imageId) {
  return getImage(imageId)?.stages ?? CONFIG.stages;
}

function showGame() {
  root.innerHTML = `
    <div class="game">
      <header class="topbar">
        <div class="brand">${logoSlot()}<span>${esc(CONFIG.eventName)}</span></div>
        <div class="round-info" id="round-info"></div>
        <div class="timer hidden" id="timer"></div>
        <div class="circles-count" id="count"></div>
      </header>
      <main class="stage">
        <canvas id="canvas" aria-label="Fourier drawing"></canvas>
        <div id="answer"></div>
        <div class="paused-badge hidden" id="paused">PAUSED</div>
        <div class="stage-track" id="track"></div>
      </main>
      <aside class="sidebar">
        <h2>Scoreboard</h2>
        <p class="hint" id="award-hint"></p>
        <div id="players"></div>
      </aside>
      <footer class="controls">
        <button class="primary" data-act="next"><kbd>Space</kbd>More circles</button>
        <button data-act="reveal"><kbd>R</kbd>Reveal</button>
        <button data-act="round" id="next-round"><kbd>Enter</kbd>Next round</button>
        <button data-act="undo"><kbd>U</kbd>Undo</button>
        <span class="sep"></span>
        <button data-act="pause" id="btn-pause"><kbd>P</kbd>Pause</button>
        <button data-act="redraw"><kbd>D</kbd>Redraw</button>
        <button data-act="circles" id="btn-circles"><kbd>C</kbd>Circles</button>
        <label title="Speed (+ / −)">Speed <input type="range" id="speed" min="${CONFIG.speed.min}" max="${CONFIG.speed.max}" step="0.25" value="${store.settings.speed}" /></label>
        <button data-act="timer" id="btn-timer"><kbd>T</kbd>Timer</button>
        <button data-act="mute" id="btn-mute"><kbd>M</kbd>Sound</button>
        <button data-act="fullscreen"><kbd>F</kbd>Fullscreen</button>
        <button data-act="menu"><kbd>Esc</kbd>Menu</button>
      </footer>
    </div>`;

  renderer = new EpicycleRenderer(root.querySelector('#canvas'), { loopSeconds: CONFIG.loopSeconds });
  renderer.speed = store.settings.speed;
  renderer.showCircles = store.settings.showCircles;

  root.querySelector('.controls').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (b) act(b.dataset.act);
  });
  root.querySelector('#speed').addEventListener('input', (e) => setSpeed(Number(e.target.value)));
  root.querySelector('#players').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-id]');
    if (b) doAward(b.dataset.id);
  });

  loadStage({ restart: true, instantReveal: store.game.revealed });
  updateAll();
  startLoop((dt) => {
    renderer.frame(dt);
    tickTimer(dt);
  });
}

/** Point the renderer at the current stage (or the full reveal). */
function loadStage({ restart = true, instantReveal = false } = {}) {
  const { rounds, roundIndex, stageIndex, revealed } = store.game;
  const id = rounds[roundIndex];
  const sorted = sortedCoefficients(id);
  if (revealed) {
    renderer.setCoefficients(topCircles(sorted, CONFIG.revealCircles), { restart, speedBoost: 2.5 });
    renderer.setFill(true);
    renderer.setLayout({ scale: 0.34, centerY: 0.6 }); // make room for the answer above
    if (instantReveal) renderer.progress = 1;
  } else {
    renderer.setCoefficients(topCircles(sorted, stagesFor(id)[stageIndex]), { restart });
    renderer.setFill(false);
    renderer.setLayout({ scale: 0.42, centerY: 0.48 });
  }
  timerLeft = CONFIG.timer.secondsPerStage;
  lastTick = -1;
}

function updateAll() {
  const g = store.game;
  const id = g.rounds[g.roundIndex];
  const img = getImage(id);
  const stages = stagesFor(id);
  const circles = g.revealed ? Math.min(CONFIG.revealCircles, sortedCoefficients(id).length - 1) : stages[g.stageIndex];
  const $ = (sel) => root.querySelector(sel);

  $('#round-info').innerHTML = `Round <b>${g.roundIndex + 1}</b> / ${g.rounds.length} · <span class="cat">${esc(img?.category ?? '')}</span>`;
  $('#count').textContent = g.revealed ? `Full detail · ${circles} circles` : `Circles: ${circles}`;
  $('#track').classList.toggle('hidden', g.revealed);
  $('#track').innerHTML = stages
    .map((n, i) => {
      const cls = g.revealed ? 'done' : i < g.stageIndex ? 'done' : i === g.stageIndex ? 'current' : '';
      return `<div class="pill ${cls}">${n}<small>${pointsForStage(i, CONFIG.points)} pts</small></div>`;
    })
    .join('');

  const winner = g.players.find((p) => p.id === g.roundWinner);
  const last = g.history[g.history.length - 1];
  $('#answer').innerHTML = g.revealed
    ? `<div class="answer"><div class="name">${esc(img?.answer ?? '')}</div>
        <div class="who">${winner ? `<b>${esc(winner.name)}</b> got it with ${stages[last?.stage ?? 0]} circles · +${last?.points ?? 0}` : 'Nobody got this one'}</div></div>`
    : '';

  $('#award-hint').innerHTML = g.roundWinner
    ? 'Round won. <kbd>Enter</kbd> for the next round.'
    : `First correct shout? Click the name or press their number. Worth <b>${pointsForStage(g.stageIndex, CONFIG.points)}</b> now.`;
  const ranked = standings(g.players);
  const rankOf = new Map(ranked.map((p) => [p.id, p.rank]));
  $('#players').innerHTML = g.players
    .map((p, i) => {
      const key = i < 9 ? i + 1 : i === 9 ? 0 : '';
      return `<button class="player-btn ${p.id === g.roundWinner ? 'winner' : ''}" data-id="${p.id}" ${g.roundWinner ? 'disabled' : ''}>
        <kbd>${key}</kbd><span>${esc(p.name)} ${rankOf.get(p.id) === 1 && p.score > 0 ? '👑' : ''}</span><span class="score">${p.score}</span></button>`;
    })
    .join('');

  $('#next-round').innerHTML = g.roundIndex >= g.rounds.length - 1 ? '<kbd>Enter</kbd>Finish' : '<kbd>Enter</kbd>Next round';
  $('#btn-pause').classList.toggle('on', renderer.paused);
  $('#paused').classList.toggle('hidden', !renderer.paused);
  $('#btn-circles').classList.toggle('on', store.settings.showCircles);
  $('#btn-timer').classList.toggle('on', store.settings.timerOn);
  $('#btn-mute').innerHTML = `<kbd>M</kbd>${store.settings.muted ? 'Muted' : 'Sound'}`;
  $('#btn-mute').classList.toggle('on', !store.settings.muted);
  $('#timer').classList.toggle('hidden', !store.settings.timerOn || g.revealed);
  renderTimer();
}

function renderTimer() {
  const el = root.querySelector('#timer');
  if (!el) return;
  const s = Math.max(0, Math.ceil(timerLeft));
  el.textContent = s > 0 ? `${s}s` : "Time's up";
  el.classList.toggle('low', s <= 5);
}

function tickTimer(dt) {
  if (!store.settings.timerOn || store.game.revealed || renderer.paused || modalOpen || timerLeft <= 0) return;
  timerLeft -= dt;
  const s = Math.ceil(timerLeft);
  if (s !== lastTick) {
    lastTick = s;
    if (s <= 0) sfx.timeUp();
    else if (s <= 5) sfx.tick();
    renderTimer();
  }
}

function setSpeed(v) {
  const s = Math.min(CONFIG.speed.max, Math.max(CONFIG.speed.min, v));
  store.settings.speed = s;
  if (renderer) renderer.speed = s;
  const slider = root.querySelector('#speed');
  if (slider) slider.value = s;
  persist();
}

function commit(next, after) {
  if (next === store.game) return false;
  store.game = next;
  persist();
  after?.();
  return true;
}

function doAward(playerId) {
  if (commit(G.award(store.game, playerId, CONFIG.points))) {
    sfx.award();
    loadStage({ restart: true });
    updateAll();
    root.querySelector(`.player-btn[data-id="${playerId}"]`)?.classList.add('flash');
  }
}

function act(name) {
  const g = store.game;
  switch (name) {
    case 'next': {
      const stages = stagesFor(g.rounds[g.roundIndex]);
      if (g.revealed) return toast('Already revealed. Press Enter for the next round.');
      if (g.stageIndex >= stages.length - 1) return toast('Last stage. Press R to reveal.');
      commit(G.nextStage(g, stages.length), () => {
        sfx.stage();
        loadStage({ restart: true });
        updateAll();
      });
      break;
    }
    case 'reveal':
      commit(G.reveal(g), () => {
        sfx.reveal();
        loadStage({ restart: true });
        updateAll();
      });
      break;
    case 'round':
      if (!g.revealed) return toast('Reveal the answer first (R), or award a player.');
      commit(G.nextRound(g), () => {
        sfx.click();
        if (store.game.phase === 'final') return route();
        loadStage({ restart: true });
        updateAll();
      });
      break;
    case 'undo': {
      const last = g.history[g.history.length - 1];
      if (!last) return toast('Nothing to undo');
      const who = g.players.find((p) => p.id === last.playerId)?.name ?? 'player';
      commit(G.undoAward(g), () => {
        sfx.undo();
        toast(`Removed ${last.points} points from ${who}`);
        loadStage({ restart: true });
        updateAll();
      });
      break;
    }
    case 'pause':
      renderer.paused = !renderer.paused;
      updateAll();
      break;
    case 'redraw':
      renderer.restart();
      break;
    case 'circles':
      store.settings.showCircles = !store.settings.showCircles;
      renderer.showCircles = store.settings.showCircles;
      persist();
      updateAll();
      break;
    case 'timer':
      store.settings.timerOn = !store.settings.timerOn;
      timerLeft = CONFIG.timer.secondsPerStage;
      lastTick = -1;
      persist();
      updateAll();
      break;
    case 'mute':
      toggleMute();
      updateAll();
      break;
    case 'fullscreen':
      toggleFullscreen();
      break;
    case 'menu':
      openMenu();
      break;
    default:
  }
}

/* ------------------------------------------------------------------ final screen */

function showFinal() {
  const ranked = standings(store.game.players);
  const top = ranked.filter((p) => p.rank === 1);
  const title = top.length > 1 ? `It's a tie!` : `${esc(top[0]?.name ?? '')} wins!`;
  const medal = ['🥇', '🥈', '🥉'];
  const podium = [ranked[1], ranked[0], ranked[2]]
    .map((p) => p && `<div class="p${p.rank > 3 ? 3 : p.rank}"><div class="medal">${medal[Math.min(p.rank, 3) - 1]}</div><div class="nm">${esc(p.name)}</div><div class="sc">${p.score} pts</div></div>`)
    .filter(Boolean)
    .join('');
  root.innerHTML = `
    <canvas class="bg-canvas"></canvas>
    <div class="screen"><div class="center-panel">
      <h1 class="winner-title">${title}</h1>
      <div class="podium">${podium}</div>
      <table class="standings">${ranked.map((p) => `<tr><td>${p.rank}.</td><td>${esc(p.name)}</td><td>${p.score}</td></tr>`).join('')}</table>
      <div class="big-actions">
        <button class="primary" id="again">Play again (same players)</button>
        <button id="change">Change players</button>
        <button id="back">Back to last round</button>
      </div>
    </div></div>`;
  sfx.win();
  const bg = new EpicycleRenderer(root.querySelector('.bg-canvas'), { loopSeconds: 10, scale: 0.4, color: '#ffe08a', glow: '255, 207, 90' });
  const heart = IMAGES.find((i) => i.id === 'star') ?? IMAGES[0];
  if (heart) bg.setCoefficients(topCircles(sortedCoefficients(heart.id), 60));
  renderer = bg;
  startLoop((dt) => bg.frame(dt));
  root.querySelector('#again').addEventListener('click', () => newGame());
  root.querySelector('#change').addEventListener('click', () => {
    store.game = G.initialState();
    persist();
    route();
  });
  root.querySelector('#back').addEventListener('click', () => {
    store.game = G.backToGame(store.game);
    persist();
    route();
  });
}

/* ------------------------------------------------------------------ overlays */

function openModal(html, onClick) {
  closeModal();
  modalOpen = true;
  const ov = h(`<div class="overlay" role="dialog" aria-modal="true"><div class="modal">${html}</div></div>`);
  ov.addEventListener('click', (e) => {
    if (e.target === ov) return closeModal();
    const b = e.target.closest('button[data-m]');
    if (b) onClick?.(b.dataset.m);
  });
  document.body.appendChild(ov);
  ov.querySelector('button')?.focus();
  return ov;
}

function closeModal() {
  document.querySelectorAll('.overlay').forEach((o) => {
    o.dispatchEvent(new Event('close'));
    o.remove();
  });
  modalOpen = false;
}

function confirmModal(text, okLabel, onOk) {
  openModal(
    `<h2>Are you sure?</h2><p>${text}</p><div class="row"><button class="danger" data-m="ok">${okLabel}</button><button data-m="cancel">Cancel</button></div>`,
    (m) => {
      closeModal();
      if (m === 'ok') onOk();
    },
  );
}

function openMenu() {
  const playing = store.game.phase === 'playing';
  openModal(
    `<h2>Menu</h2><div class="menu">
      <button data-m="resume"><kbd>Esc</kbd>Back to the game</button>
      <button data-m="howto"><kbd>H</kbd>How it works (for the audience)</button>
      <button data-m="keys"><kbd>?</kbd>Keyboard shortcuts</button>
      ${playing ? '<button data-m="end">End game now and show the winner</button>' : ''}
      <button data-m="restart">New game with the same players</button>
      <button data-m="setup">Change players (ends this game)</button>
      <button class="danger" data-m="wipe">Admin: erase all saved data</button>
    </div>`,
    (m) => {
      if (m === 'resume') return closeModal();
      if (m === 'howto') return openHowTo();
      if (m === 'keys') return openKeys();
      if (m === 'end') {
        return confirmModal('Finish the game now and show the final scores?', 'End game', () => {
          store.game = { ...store.game, phase: 'final' };
          persist();
          route();
        });
      }
      if (m === 'restart') return confirmModal('Scores go back to 0 and new pictures are picked.', 'New game', () => newGame());
      if (m === 'setup') {
        return confirmModal('This ends the current game. The player list is kept.', 'Change players', () => {
          store.game = G.initialState();
          persist();
          route();
        });
      }
      if (m === 'wipe') {
        return confirmModal('Erase the saved game, players and settings on this computer?', 'Erase everything', () => {
          clear(KEY);
          store.game = G.initialState();
          store.setupPlayers = [];
          route();
        });
      }
    },
  );
}

function openKeys() {
  const rows = [
    ['Space / →', 'More circles (next stage)'],
    ['R', 'Reveal the answer'],
    ['1 … 9, 0', 'Award the round to player 1 … 10'],
    ['U', 'Undo the last award'],
    ['Enter', 'Next round'],
    ['P', 'Pause / resume the drawing'],
    ['D', 'Redraw from the start'],
    ['C', 'Show / hide circles'],
    ['+ / −', 'Faster / slower'],
    ['T', 'Timer on / off'],
    ['M', 'Mute'],
    ['F', 'Fullscreen'],
    ['H', 'How it works'],
    ['Esc', 'Menu'],
  ];
  openModal(
    `<h2>Keyboard shortcuts</h2><div class="keys">${rows.map(([k, v]) => `<kbd>${k}</kbd><span>${v}</span>`).join('')}</div>
     <p class="row"><button data-m="close">Close</button></p>`,
    () => closeModal(),
  );
}

function openHowTo() {
  const ov = openModal('', () => closeModal());
  const stop = showHowItWorks(ov.querySelector('.modal'), () => closeModal());
  ov.addEventListener('close', stop);
  ov.querySelector('.modal').style.width = 'min(1000px, 94vw)';
}

/* ------------------------------------------------------------------ helpers */

function logoSlot() {
  return `<div class="logo-slot">${CONFIG.logo ? `<img src="${esc(CONFIG.logo)}" alt="${esc(CONFIG.eventName)} logo" />` : 'LOGO'}</div>`;
}

function toggleMute() {
  store.settings.muted = !store.settings.muted;
  setMuted(store.settings.muted);
  persist();
  if (!isMuted()) sfx.click();
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.().catch(() => toast('Fullscreen was blocked by the browser'));
}

let toastTimer = 0;
function toast(msg) {
  document.querySelector('.toast')?.remove();
  const t = h(`<div class="toast">${esc(msg)}</div>`);
  document.body.appendChild(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 2200);
}

function onKey(e) {
  const typing = e.target instanceof HTMLInputElement && e.target.type !== 'checkbox' && e.target.type !== 'range';
  if (e.key === 'Escape') {
    if (modalOpen) closeModal();
    else if (store.game.phase === 'playing') openMenu();
    return;
  }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && store.game.phase === 'playing' && !typing) {
      e.preventDefault();
      act('undo');
    }
    return;
  }
  const k = e.key.toLowerCase();
  if (k === 'f') return toggleFullscreen();
  if (k === 'm') {
    toggleMute();
    if (store.game.phase === 'playing') updateAll();
    return;
  }
  if (k === 'h') return modalOpen ? closeModal() : openHowTo();
  if (modalOpen) return;
  if (store.game.phase !== 'playing') return;
  if (/^[0-9]$/.test(k)) {
    const i = k === '0' ? 9 : Number(k) - 1;
    const p = store.game.players[i];
    if (p) doAward(p.id);
    return;
  }
  const map = { ' ': 'next', arrowright: 'next', n: 'next', r: 'reveal', enter: 'round', u: 'undo', p: 'pause', d: 'redraw', c: 'circles', t: 'timer' };
  if (k === '?') return openKeys();
  if (k === '+' || k === '=') return setSpeed(store.settings.speed + 0.25);
  if (k === '-' || k === '_') return setSpeed(store.settings.speed - 0.25);
  if (map[k]) {
    e.preventDefault();
    act(map[k]);
  }
}
