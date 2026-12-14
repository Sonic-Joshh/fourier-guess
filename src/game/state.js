/**
 * Game state machine. Every function is pure: it takes a state and returns a new one
 * (or the same object when the action does not apply), so the UI can save/undo safely.
 *
 * phase: 'setup' → 'playing' → 'final'
 */
import { pointsForStage } from './scoring.js';

/**
 * @typedef {{id:string,name:string,score:number}} Player
 * @typedef {{type:'award', round:number, stage:number, playerId:string, points:number}} AwardEvent
 * @typedef {{
 *   phase:'setup'|'playing'|'final',
 *   players: Player[],
 *   rounds: string[],
 *   roundIndex: number,
 *   stageIndex: number,
 *   revealed: boolean,
 *   roundWinner: string|null,
 *   history: AwardEvent[],
 * }} GameState
 */

/** @returns {GameState} */
export function initialState() {
  return { phase: 'setup', players: [], rounds: [], roundIndex: 0, stageIndex: 0, revealed: false, roundWinner: null, history: [] };
}

/** Start a game with these players and image ids. Scores reset to 0. */
export function startGame(state, players, rounds) {
  if (players.length === 0) throw new Error('Add at least one player');
  if (rounds.length === 0) throw new Error('No images available');
  return {
    ...initialState(),
    phase: 'playing',
    players: players.map((p) => ({ ...p, score: 0 })),
    rounds: [...rounds],
  };
}

/** Show more circles. Does nothing once revealed or at the last stage. */
export function nextStage(state, stageCount) {
  if (state.phase !== 'playing' || state.revealed) return state;
  if (state.stageIndex >= stageCount - 1) return state;
  return { ...state, stageIndex: state.stageIndex + 1 };
}

/** Show the full outline and the answer. */
export function reveal(state) {
  if (state.phase !== 'playing' || state.revealed) return state;
  return { ...state, revealed: true };
}

/**
 * The first correct shout wins the round: award points for the current stage and reveal.
 * Only one award per round; wrong guesses cost nothing so they need no action.
 */
export function award(state, playerId, pointsTable) {
  if (state.phase !== 'playing' || state.roundWinner) return state;
  if (!state.players.some((p) => p.id === playerId)) return state;
  const points = pointsForStage(state.stageIndex, pointsTable);
  return {
    ...state,
    revealed: true,
    roundWinner: playerId,
    players: state.players.map((p) => (p.id === playerId ? { ...p, score: p.score + points } : p)),
    history: [...state.history, { type: 'award', round: state.roundIndex, stage: state.stageIndex, playerId, points }],
  };
}

/**
 * Undo the last award (e.g. the host clicked the wrong name).
 * If it was this round's award, the round is reopened at the stage it was given.
 */
export function undoAward(state) {
  const last = state.history[state.history.length - 1];
  if (!last) return state;
  const sameRound = state.phase === 'playing' && last.round === state.roundIndex;
  return {
    ...state,
    players: state.players.map((p) => (p.id === last.playerId ? { ...p, score: p.score - last.points } : p)),
    history: state.history.slice(0, -1),
    ...(sameRound ? { roundWinner: null, revealed: false, stageIndex: last.stage } : {}),
  };
}

/** Move to the next round, or to the final screen after the last one. */
export function nextRound(state) {
  if (state.phase !== 'playing') return state;
  if (state.roundIndex >= state.rounds.length - 1) return { ...state, phase: 'final' };
  return { ...state, roundIndex: state.roundIndex + 1, stageIndex: 0, revealed: false, roundWinner: null };
}

/** Back from the final screen to the last round (e.g. to fix a score). */
export function backToGame(state) {
  if (state.phase !== 'final') return state;
  return { ...state, phase: 'playing' };
}

/** Sanity-check state loaded from storage; returns null if it is unusable. */
export function validateState(s) {
  if (!s || typeof s !== 'object') return null;
  if (!['setup', 'playing', 'final'].includes(s.phase)) return null;
  if (!Array.isArray(s.players) || !Array.isArray(s.rounds) || !Array.isArray(s.history)) return null;
  if (!s.players.every((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && Number.isFinite(p.score))) return null;
  if (!Number.isInteger(s.roundIndex) || !Number.isInteger(s.stageIndex)) return null;
  if (s.phase !== 'setup' && (s.roundIndex < 0 || s.roundIndex >= s.rounds.length)) return null;
  return { ...initialState(), ...s };
}
