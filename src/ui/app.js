/**
 * UI controller: builds the screens, wires buttons and keyboard shortcuts, and saves
 * everything to localStorage after each change so a refresh never loses a game.
 * All game rules live in ../game (pure functions); this file only calls them.
 */
import { CONFIG } from '../config.js';
import { IMAGES, getImage, sortedCoefficients } from '../data/images.js';
import { topCircles, approximationError } from '../fourier/dft.js';
import { EpicycleRenderer } from '../render/epicycles.js';
import { sfx, setMuted, isMuted, penTone } from '../audio/sfx.js';
import * as G from '../game/state.js';
import { pickRounds, rememberPlayed } from '../game/rounds.js';
import { addPlayer, renamePlayer, removePlayer } from '../game/players.js';
import { pointsForStage, standings } from '../game/scoring.js';
import { load, save, clear } from '../game/storage.js';
import { stageTimer } from '../game/timer.js';
import { h, esc } from './dom.js';
import { showHowItWorks } from './howto.js';
import { formulaHtml, termsHtml } from './maths.js';
import { HostLink } from './hostlink.js';

const KEY = CONFIG.storageKey;

/** Everything that survives a refresh. */
let store = {
  game: G.initialState(),
  setupPlayers: [],
  /** picture ids of earlier games, newest first, so the next game picks fresh ones */
  recent: [],
  settings: {
    speed: CONFIG.speed.default,
    muted: false,
    timerOn: CONFIG.timer.enabledByDefault,
    rounds: CONFIG.roundsPerGame,
  },
};

let root;
let renderer = null;
let rafId = 0;
let lastTime = 0;
let bufferElapsed = 0;
let lastTick = -1;
let modalOpen = false;
let peeking = false;
/** true once the revealed outline has closed and the answer is on screen */
let answerShown = false;
const host = new HostLink((msg) => onHostCommand(msg));

function persist() {
  save(KEY, store);
}

function restore() {
  const saved = load(KEY);
  if (!saved) return;
  const game = G.validateState(saved.game);
  // drop a saved game whose pictures no longer exist (e.g. images.json was edited)
  if (game && game.rounds.every((id) => getImage(id))) store.game = game;
  if (Array.isArray(saved.setupPlayers)) store.setupPlayers = saved.setupPlayers.filter((p) => p && p.id && p.name);
  if (Array.isArray(saved.recent)) store.recent = saved.recent.filter((id) => typeof id === 'string');
  if (saved.settings) store.settings = { ...store.settings, ...saved.settings };
}

export function startApp(el) {
  root = el;
  // the old 8-round default becomes the new 10-round default
  restore();
  setMuted(store.settings.muted);
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('resize', () => {
    renderer?.resize();
    if (renderer && store.game.phase === 'playing' && root.querySelector('.game')) renderer.setLayout(drawingLayout(store.game.revealed));
  });
  // Browsers only allow sound after a user gesture, and may suspend it later (tab hidden, phone
  // locked, a call): try on every gesture. unlock() returns at once when sound is already running.
  const unlock = () => sfx.unlock();
  for (const ev of ['pointerdown', 'pointerup', 'keydown', 'touchend', 'click']) window.addEventListener(ev, unlock, { capture: true, passive: true });
  // Never let one bad frame or handler stop the show: log and carry on.
  window.addEventListener('error', (e) => console.error('[fourier-guess]', e.error ?? e.message));
  route();
}

function route() {
  closeModal();
  penTone(null);
  const { phase } = store.game;
  if (phase === 'playing') showGame();
  else if (phase === 'final') showFinal();
  else showSetup();
  host.send(hostSnapshot());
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
    <div class="page">
      <div class="col">
        <div class="brand">${logoSlot()}<span>${esc(CONFIG.eventName)} · ${esc(CONFIG.tagline)}</span></div>
        <h1 class="title">Guess the<br><em>drawing</em></h1>
        <p class="lede">Circles spinning on circles trace a hidden picture. We start with two. Each stage adds more and the picture sharpens. Shout the answer first, with as few circles as you can.</p>
        <div class="eq">${formulaHtml('N')}</div>
      </div>
      <div class="col panel">
        <h2>Players</h2>
        <form class="field" id="add-form" autocomplete="off">
          <input type="text" id="name" placeholder="Name, then Enter" maxlength="24" aria-label="Player name" />
          <button class="solid" type="submit">Add</button>
        </form>
        <div class="error" id="err"></div>
        <ul class="players" id="plist"></ul>
        <div class="opts">
          <label>Rounds <input type="number" id="rounds" min="1" max="${imagesCount}" value="${rounds}" /></label>
          <label><input type="checkbox" id="timer" ${store.settings.timerOn ? 'checked' : ''}/> Timer: each stage ends ${CONFIG.timer.bufferSeconds} s after ${CONFIG.timer.passes - 1} retraces</label>
        </div>
        <div class="actions">
          <button class="solid" id="start">Start game</button>
          <button id="howto">How it works</button>
        </div>
        <p class="small">${imagesCount} pictures. Press <kbd>F</kbd> for fullscreen, <kbd>Esc</kbd> for the menu during a game.</p>
      </div>
    </div>`;

  const bg = new EpicycleRenderer(root.querySelector('.bg-canvas'), { loopSeconds: 14, scale: 0.4, centerX: 0.3, centerY: 0.52 });
  let bgIndex = Math.floor(Math.random() * IMAGES.length);
  const showBg = () => {
    if (!IMAGES.length) return;
    bg.setCoefficients(topCircles(sortedCoefficients(IMAGES[bgIndex % IMAGES.length].id), 90), { grow: false });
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
        (p, i) => `<li data-id="${esc(p.id)}"><span class="num">${i + 1}</span>
          <input type="text" value="${esc(p.name)}" maxlength="24" aria-label="Rename player ${i + 1}" />
          <button title="Remove" aria-label="Remove ${esc(p.name)}"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button></li>`,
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
    store.setupPlayers = removePlayer(store.setupPlayers, btn.closest('li').dataset.id);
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
  const rounds = pickRounds(IMAGES, store.settings.rounds, {
    plan: CONFIG.roundPlan,
    progressive: CONFIG.progressiveDifficulty,
    recent: store.recent,
  });
  store.recent = rememberPlayed(store.recent, rounds, Math.floor(IMAGES.length * 0.6));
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
      <header class="top">
        <div class="brand">${logoSlot()}<span>${esc(CONFIG.eventName)}</span></div>
        <div class="round" id="round"></div>
        <div class="cat" id="cat"></div>
        <span class="spacer"></span>
        <div class="timer hidden" id="timer"></div>
      </header>
      <main class="stage">
        <canvas id="canvas" aria-label="Fourier drawing"></canvas>
        <div class="timebar hidden" id="timebar"><i></i></div>
        <section class="maths" id="maths">
          <div id="formula"></div>
          <div id="terms"></div>
          <div class="pen-t" id="pen-t"></div>
        </section>
        <div class="nblock">
          <div class="n" id="n"></div>
          <div class="err" id="err"></div>
          <div class="ladder" id="ladder"></div>
          <div class="worth" id="worth"></div>
        </div>
        <div id="answer"></div>
        <div class="paused hidden" id="paused">paused</div>
        <div class="peek hidden" id="peek"></div>
      </main>
      <aside class="board">
        <h2>Scores</h2>
        <p class="hint" id="hint"></p>
        <div id="players"></div>
      </aside>
      <footer class="controls" id="controls">
        <button class="solid primary" data-act="next" id="btn-next">More circles<span class="key">space</span></button>
        <button data-act="round" id="next-round">Next round<span class="key">enter</span></button>
        <span class="gap"></span>
        <button data-act="pause" id="btn-pause">Pause<span class="key">P</span></button>
        <button class="phone-only" data-act="options" id="btn-options" aria-expanded="false" aria-label="More options">More</button>
        <div class="extras" id="extras">
          <label>Speed <input type="range" id="speed" min="${CONFIG.speed.min}" max="${CONFIG.speed.max}" step="0.25" value="${store.settings.speed}" /></label>
          <button data-act="timer" id="btn-timer">Timer<span class="key">T</span></button>
          <button data-act="mute" id="btn-mute">Sound<span class="key">M</span></button>
          <button data-act="fullscreen">Fullscreen<span class="key">F</span></button>
          <button class="phone-only" data-act="undo">Undo award</button>
          <button class="host-btn" data-act="host">Host screen<span class="key">V</span></button>
          <button data-act="menu">Menu<span class="key">esc</span></button>
        </div>
      </footer>
    </div>`;

  renderer = new EpicycleRenderer(root.querySelector('#canvas'), { loopSeconds: CONFIG.loopSeconds });
  renderer.speed = store.settings.speed;
  renderer.onClosed = () => showAnswer(true);
  // full volume on the first pass, softer while the finished shape keeps being retraced
  renderer.onPen = (rel, firstPass) => {
    if (CONFIG.drawingTone && !modalOpen) penTone(rel, firstPass ? 1 : CONFIG.retraceToneLevel);
  };

  root.querySelector('.controls').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (b) act(b.dataset.act);
  });
  root.querySelector('#speed').addEventListener('input', (e) => setSpeed(Number(e.target.value)));
  root.querySelector('#players').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-id]');
    if (b) doAward(b.dataset.id);
  });

  loadStage({ instant: store.game.revealed });
  updateAll();
  const penT = root.querySelector('#pen-t');
  startLoop((dt) => {
    renderer.frame(dt);
    tickTimer(dt);
    penT.textContent = `t = ${(renderer.progress % 1).toFixed(3)}`;
  });
}

/** Same breakpoint as the CSS: phones and small tablets, either way up. */
const compact = () => window.matchMedia('(max-width: 820px), (max-height: 520px)').matches;

/** Phone portrait: the maths panel is hidden, so the drawing sits centred above the N block. */
const narrow = () => window.matchMedia('(max-width: 820px) and (orientation: portrait)').matches;
function drawingLayout(revealed) {
  if (narrow()) return revealed ? { scale: 0.4, centerX: 0.5, centerY: 0.5 } : { scale: 0.46, centerX: 0.5, centerY: 0.44 };
  return revealed ? { scale: 0.32, centerX: 0.6, centerY: 0.58 } : { scale: 0.38, centerX: 0.6, centerY: 0.5 };
}

/** Point the renderer at the current stage (or the full reveal). */
function loadStage({ instant = false } = {}) {
  const { rounds, roundIndex, stageIndex, revealed } = store.game;
  const id = rounds[roundIndex];
  const sorted = sortedCoefficients(id);
  answerShown = false;
  if (revealed) {
    renderer.setLayout(drawingLayout(true));
    renderer.setCoefficients(topCircles(sorted, CONFIG.revealCircles), { reveal: true, grow: false, instant, speedBoost: 2.2 });
    if (instant) answerShown = true;
  } else {
    renderer.setLayout(drawingLayout(false));
    renderer.setCoefficients(topCircles(sorted, stagesFor(id)[stageIndex]), { grow: true, instant });
  }
  bufferElapsed = 0;
  lastTick = -1;
}

function timerState() {
  return stageTimer({
    progress: renderer?.progress ?? 0,
    passes: CONFIG.timer.passes,
    secondsPerPass: CONFIG.loopSeconds / (renderer?.speed || 1),
    buffer: CONFIG.timer.bufferSeconds,
    bufferElapsed,
  });
}

/** Called when the revealed outline closes: show the answer with a pop. */
function showAnswer(withSound) {
  answerShown = true;
  if (withSound) sfx.pop();
  updateAll();
}

function circlesNow() {
  const g = store.game;
  const id = g.rounds[g.roundIndex];
  return g.revealed ? Math.min(CONFIG.revealCircles, sortedCoefficients(id).length - 1) : stagesFor(id)[g.stageIndex];
}

let lastN = null;
function updateAll() {
  const g = store.game;
  if (g.phase !== 'playing') return;
  const id = g.rounds[g.roundIndex];
  const img = getImage(id);
  const stages = stagesFor(id);
  const circles = circlesNow();
  const sorted = sortedCoefficients(id);
  const $ = (sel) => root.querySelector(sel);
  if (!$('#round')) return;

  $('#round').innerHTML = `Round ${g.roundIndex + 1} of ${g.rounds.length}`;
  $('#cat').innerHTML = img?.category ? `it’s ${article(img.category)} <b>${esc(categoryWords(img.category))}</b>` : '';
  $('#formula').innerHTML = formulaHtml(circles);
  $('#terms').innerHTML = termsHtml(topCircles(sorted, circles));
  const err = approximationError(sorted, circles) * 100;
  $('#n').innerHTML = `N = <b class="${lastN !== circles ? 'bump' : ''}">${circles}</b>${g.revealed ? '<small>full detail</small>' : ''}`;
  lastN = circles;
  $('#err').textContent = `approximation error = ${err.toFixed(2)}%`;
  $('#ladder').innerHTML = stages
    .map((n, i) => `<span class="${g.revealed || i < g.stageIndex ? 'past' : i === g.stageIndex ? 'now' : ''}">${n}</span>`)
    .join('');
  $('#worth').innerHTML = g.revealed ? '' : `a correct guess now is worth <b>${pointsForStage(g.stageIndex, CONFIG.points)}</b> points`;

  const winner = g.players.find((p) => p.id === g.roundWinner);
  const last = g.history[g.history.length - 1];
  $('#answer').innerHTML =
    g.revealed && answerShown
      ? `<div class="answer"><div class="name">${esc(img?.answer ?? '')}</div>
          <div class="who">${winner ? `<b>${esc(winner.name)}</b> got it with ${stages[last?.stage ?? 0]} circles · +${last?.points ?? 0}` : 'Nobody got this one'}</div></div>`
      : '';

  $('#hint').innerHTML = g.roundWinner
    ? 'Round won. Press <kbd>enter</kbd> for the next round.'
    : g.revealed
      ? 'Press <kbd>enter</kbd> for the next round.'
      : 'First correct shout? Click the name or press their number.';
  const ranked = standings(g.players);
  const rankOf = new Map(ranked.map((p) => [p.id, p.rank]));
  $('#players').innerHTML = g.players
    .map((p, i) => {
      const key = i < 9 ? i + 1 : i === 9 ? 0 : '';
      const lead = rankOf.get(p.id) === 1 && p.score > 0;
      return `<button class="row-player ${p.id === g.roundWinner ? 'won' : ''} ${lead ? 'lead' : ''}" data-id="${esc(p.id)}" ${g.roundWinner ? 'disabled' : ''}>
        <span class="k">${key}</span><span>${esc(p.name)}</span><span class="sc">${p.score}</span></button>`;
    })
    .join('');

  const primary = $('#btn-next');
  if (compact()) {
    // phones have no keyboard: one big button that does the obvious next thing
    const stages = stagesFor(g.rounds[g.roundIndex]);
    // Next round has its own button; this one turns into Reveal at the last stage (no R key on a phone)
    const [act, label] = !g.revealed && g.stageIndex >= stages.length - 1 ? ['reveal', 'Reveal'] : ['next', 'More circles'];
    primary.dataset.act = act;
    primary.textContent = label;
  } else {
    primary.dataset.act = 'next';
    primary.innerHTML = 'More circles<span class="key">space</span>';
  }
  $('#next-round').innerHTML = g.roundIndex >= g.rounds.length - 1 ? 'Finish<span class="key">enter</span>' : 'Next round<span class="key">enter</span>';
  // after the reveal the emphasis moves from More circles to Next round
  $('#next-round').classList.toggle('solid', compact() && g.revealed);
  primary.classList.toggle('solid', !(compact() && g.revealed));
  $('#btn-pause').classList.toggle('on', renderer.paused);
  $('#paused').classList.toggle('hidden', !renderer.paused);
  $('#btn-timer').classList.toggle('on', store.settings.timerOn);
  $('#btn-mute').innerHTML = `${store.settings.muted ? 'Muted' : 'Sound'}<span class="key">M</span>`;
  $('#btn-mute').classList.toggle('on', !store.settings.muted);
  const timerVisible = store.settings.timerOn && !g.revealed;
  $('#timer').classList.toggle('hidden', !timerVisible);
  $('#timebar').classList.toggle('hidden', !timerVisible);
  $('#peek').classList.toggle('hidden', !peeking);
  $('#peek').textContent = peeking ? `answer: ${img?.answer ?? ''}` : '';
  renderTimer();
  host.send(hostSnapshot());
}

function renderTimer() {
  const el = root.querySelector('#timer');
  if (!el) return;
  const { left, total } = timerState();
  const s = Math.max(0, Math.ceil(left));
  el.textContent = `${s}`;
  const low = s <= 5;
  el.classList.toggle('low', low);
  const bar = root.querySelector('#timebar');
  bar.classList.toggle('low', low);
  bar.firstElementChild.style.transform = `scaleX(${total > 0 ? Math.max(0, left / total) : 0})`;
}

/**
 * Timer per stage, driven by the drawing (see game/timer.js). When it runs out: add circles, or
 * after the last stage reveal the answer (nobody scores). It never starts the next round by itself.
 */
function tickTimer(dt) {
  const g = store.game;
  if (!store.settings.timerOn || g.revealed || renderer.paused || modalOpen || renderer.grow < 1) return;
  if (renderer.progress >= CONFIG.timer.passes) bufferElapsed += dt;
  renderTimer();
  const { left, done } = timerState();
  const s = Math.ceil(left);
  if (s !== lastTick) {
    lastTick = s;
    if (s > 0 && s <= 5) sfx.tick();
  }
  if (done) {
    sfx.timeUp();
    const stages = stagesFor(g.rounds[g.roundIndex]);
    if (g.stageIndex < stages.length - 1) act('next');
    else act('reveal');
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
  if (store.game.phase !== 'playing') return;
  if (commit(G.award(store.game, playerId, CONFIG.points))) {
    sfx.award();
    loadStage();
    updateAll();
    root.querySelector(`.row-player[data-id="${CSS.escape(playerId)}"]`)?.classList.add('flash');
  }
}

function act(name) {
  const g = store.game;
  if (g.phase !== 'playing' && !['mute', 'fullscreen', 'menu', 'host'].includes(name)) return;
  const controls = root.querySelector('#controls');
  if (name === 'options') {
    const open = controls.classList.toggle('open');
    root.querySelector('#btn-options').setAttribute('aria-expanded', String(open));
    return;
  }
  // one-off actions close the phone options tray; toggles (timer, sound) leave it open
  if (!['timer', 'mute', 'pause'].includes(name) && controls?.classList.contains('open')) {
    controls.classList.remove('open');
    root.querySelector('#btn-options').setAttribute('aria-expanded', 'false');
  }
  switch (name) {
    case 'next': {
      const stages = stagesFor(g.rounds[g.roundIndex]);
      if (g.revealed) return toast('Already revealed. Press Enter for the next round.');
      if (g.stageIndex >= stages.length - 1) return toast('That was the last stage. Press R to reveal.');
      commit(G.nextStage(g, stages.length), () => {
        sfx.stage();
        loadStage();
        updateAll();
      });
      break;
    }
    case 'reveal':
      commit(G.reveal(g), () => {
        sfx.reveal();
        loadStage();
        updateAll();
      });
      break;
    case 'round':
      if (!g.revealed) return toast('Reveal the answer first (R), or award a player.');
      commit(G.nextRound(g), () => {
        sfx.click();
        if (store.game.phase === 'final') return route();
        loadStage();
        updateAll();
      });
      break;
    case 'undo': {
      const last = g.history[g.history.length - 1];
      if (!last) return toast('Nothing to undo');
      const who = g.players.find((p) => p.id === last.playerId)?.name ?? 'player';
      commit(G.undoAward(g), () => {
        sfx.undo();
        toast(`Took back ${last.points} points from ${who}`);
        loadStage();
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
      answerShown = !store.game.revealed ? false : answerShown;
      break;
    case 'timer':
      store.settings.timerOn = !store.settings.timerOn;
      bufferElapsed = 0;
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
    case 'host':
      if (!host.open()) toast('The browser blocked the host window. Allow pop-ups for this page.');
      break;
    case 'menu':
      openMenu();
      break;
    default:
  }
}

/* ------------------------------------------------------------------ host screen link */

function hostSnapshot() {
  const g = store.game;
  if (g.phase !== 'playing') return { phase: g.phase, players: standings(g.players) };
  const id = g.rounds[g.roundIndex];
  const img = getImage(id);
  const next = getImage(g.rounds[g.roundIndex + 1]);
  return {
    phase: 'playing',
    round: g.roundIndex + 1,
    rounds: g.rounds.length,
    answer: img?.answer ?? '',
    category: img?.category ?? '',
    nextAnswer: next?.answer ?? null,
    circles: circlesNow(),
    stage: g.stageIndex + 1,
    stages: stagesFor(id).length,
    worth: pointsForStage(g.stageIndex, CONFIG.points),
    revealed: g.revealed,
    winner: g.roundWinner,
    paused: renderer?.paused ?? false,
    players: g.players.map((p, i) => ({ id: p.id, name: p.name, score: p.score, key: i < 9 ? i + 1 : i === 9 ? 0 : '' })),
  };
}

function onHostCommand(msg) {
  if (msg.type === 'hello') return host.send(hostSnapshot());
  if (msg.type === 'award') return doAward(msg.playerId);
  if (msg.type === 'act' && ['next', 'reveal', 'round', 'undo', 'pause'].includes(msg.act)) act(msg.act);
}

/* ------------------------------------------------------------------ final screen */

function showFinal() {
  const ranked = standings(store.game.players);
  const top = ranked.filter((p) => p.rank === 1);
  const title = top.length > 1 ? `It's a <em>tie</em>` : `<em>${esc(top[0]?.name ?? '')}</em> wins`;
  root.innerHTML = `
    <canvas class="bg-canvas"></canvas>
    <div class="final"><div class="inner">
      <h1>${title}</h1>
      <p class="sub">${top.length > 1 ? top.map((p) => esc(p.name)).join(' and ') + ' share first place' : `${top[0]?.score ?? 0} points`}</p>
      <table class="standings">${ranked.map((p) => `<tr class="${p.rank === 1 ? 'first' : ''}"><td>${p.rank}.</td><td>${esc(p.name)}</td><td>${p.score}</td></tr>`).join('')}</table>
      <div class="actions">
        <button class="solid" id="again">Play again, same players</button>
        <button id="change">Change players</button>
        <button id="back">Back to the last round</button>
      </div>
    </div></div>`;
  sfx.win();
  const bg = new EpicycleRenderer(root.querySelector('.bg-canvas'), { loopSeconds: 10, scale: 0.42, color: '#f2c14e', glow: '242, 193, 78' });
  const star = IMAGES.find((i) => i.id === 'star') ?? IMAGES[0];
  if (star) bg.setCoefficients(topCircles(sortedCoefficients(star.id), 60), { grow: false });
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
  penTone(null);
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
    `<h2>Are you sure?</h2><p>${text}</p><div class="actions"><button class="solid danger" data-m="ok">${okLabel}</button><button data-m="cancel">Cancel</button></div>`,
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
      <button data-m="resume">Back to the game<span class="key">esc</span></button>
      <button data-m="host">Open the host screen (answers)<span class="key">V</span></button>
      <button data-m="howto">How it works, for the audience<span class="key">H</span></button>
      <button data-m="keys">Keyboard shortcuts<span class="key">?</span></button>
      ${playing ? '<button data-m="end">End the game now and show the winner</button>' : ''}
      <button data-m="restart">New game with the same players</button>
      <button data-m="setup">Change players (ends this game)</button>
      <button class="danger" data-m="wipe">Erase all saved data on this computer</button>
    </div>`,
    (m) => {
      if (m === 'resume') return closeModal();
      if (m === 'host') {
        closeModal();
        return act('host');
      }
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
    ['space', 'More circles (next stage)'],
    ['1 … 9, 0', 'Award the round to player 1 … 10'],
    ['enter', 'Next round (after the reveal)'],
    ['R', 'Reveal the answer now'],
    ['U', 'Undo the last award'],
    ['V', 'Open the host screen with the answers (second window)'],
    ['hold A', 'Peek at the answer in the corner. The audience sees it on a mirrored projector!'],
    ['P', 'Pause or resume the drawing'],
    ['D', 'Redraw from the start'],
    ['+ / −', 'Faster / slower'],
    ['T', 'Timer on or off'],
    ['M', 'Sound on or off'],
    ['F', 'Fullscreen'],
    ['H', 'How it works'],
    ['esc', 'Menu'],
  ];
  openModal(
    `<h2>Keyboard shortcuts</h2><div class="keys">${rows.map(([k, v]) => `<kbd>${k}</kbd><span>${v}</span>`).join('')}</div>
     <p class="actions"><button class="solid" data-m="close">Close</button></p>`,
    () => closeModal(),
  );
}

function openHowTo() {
  const ov = openModal('', () => closeModal());
  ov.querySelector('.modal').style.width = 'min(1040px, 94vw)';
  const stop = showHowItWorks(ov.querySelector('.modal'), () => closeModal());
  ov.addEventListener('close', stop);
}

/* ------------------------------------------------------------------ helpers */

/** "a" or "an" for a category name (vowel sound by first letter, good enough for our categories). */
export function article(word) {
  return /^[aeiou]/i.test(word) ? 'an' : 'a';
}

/** Category as it reads mid-sentence: "Musical instrument" → "musical instrument", "Indian state" stays. */
export function categoryWords(cat) {
  return /^(Indian|American|Greek)\b/.test(cat) ? cat : cat.charAt(0).toLowerCase() + cat.slice(1);
}

function logoSlot() {
  return `<div class="logo-slot">${CONFIG.logo ? `<img src="${esc(CONFIG.logo)}" alt="${esc(CONFIG.eventName)} logo" />` : 'logo'}</div>`;
}

function toggleMute() {
  store.settings.muted = !store.settings.muted;
  setMuted(store.settings.muted);
  if (store.settings.muted) penTone(null);
  persist();
  if (!isMuted()) sfx.click();
}

function toggleFullscreen() {
  const d = document;
  const el = d.documentElement;
  if (d.fullscreenElement || d.webkitFullscreenElement) {
    (d.exitFullscreen || d.webkitExitFullscreen)?.call(d);
    return;
  }
  const request = el.requestFullscreen || el.webkitRequestFullscreen;
  if (request) {
    Promise.resolve(request.call(el)).catch(() => toast('Fullscreen was blocked by the browser'));
    return;
  }
  // iPhone Safari has no fullscreen for web pages; a home-screen icon opens without Safari's bars.
  const standalone = navigator.standalone || window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  toast(standalone ? 'Already full screen' : 'On iPhone: tap Share, then “Add to Home Screen”, and open the game from that icon to play full screen.', 7000);
}

let toastTimer = 0;
function toast(msg, ms = 2400) {
  document.querySelector('.toast')?.remove();
  const t = h(`<div class="toast">${esc(msg)}</div>`);
  document.body.appendChild(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), ms);
}

function onKeyUp(e) {
  if (e.key.toLowerCase() === 'a' && peeking) {
    peeking = false;
    updateAll();
  }
}

function onKey(e) {
  const typing = e.target instanceof HTMLInputElement && e.target.type !== 'checkbox' && e.target.type !== 'range';
  if (e.key === 'Escape') {
    if (modalOpen) closeModal();
    else if (store.game.phase === 'playing') openMenu();
    return;
  }
  if (typing || e.altKey) return;
  if (e.ctrlKey || e.metaKey) {
    if (e.key.toLowerCase() === 'z' && store.game.phase === 'playing') {
      e.preventDefault();
      act('undo');
    }
    return;
  }
  const k = e.key.toLowerCase();
  if (k === 'f') return toggleFullscreen();
  if (k === 'm') {
    toggleMute();
    updateAll();
    return;
  }
  if (k === 'v') return act('host');
  if (k === 'h') return modalOpen ? closeModal() : openHowTo();
  if (modalOpen) return;
  if (store.game.phase !== 'playing') return;
  if (k === 'a') {
    if (!peeking && !e.repeat) {
      peeking = true;
      updateAll();
    }
    return;
  }
  if (/^[0-9]$/.test(k)) {
    const i = k === '0' ? 9 : Number(k) - 1;
    const p = store.game.players[i];
    if (p) doAward(p.id);
    return;
  }
  const map = { ' ': 'next', arrowright: 'next', n: 'next', r: 'reveal', enter: 'round', u: 'undo', p: 'pause', d: 'redraw', t: 'timer' };
  if (k === '?') return openKeys();
  if (k === '+' || k === '=') return setSpeed(store.settings.speed + 0.25);
  if (k === '-' || k === '_') return setSpeed(store.settings.speed - 0.25);
  if (map[k]) {
    e.preventDefault();
    act(map[k]);
  }
}
