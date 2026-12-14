/** Player list editing. Pure functions; each returns a new list or throws a friendly Error. */

const clean = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);

function assertUnique(players, name, exceptId) {
  const taken = players.some((p) => p.id !== exceptId && p.name.toLowerCase() === name.toLowerCase());
  if (taken) throw new Error(`"${name}" is already playing`);
}

export function addPlayer(players, rawName, { max = 12, id } = {}) {
  const name = clean(rawName);
  if (!name) throw new Error('Type a name first');
  if (players.length >= max) throw new Error(`Maximum ${max} players`);
  assertUnique(players, name);
  const newId = id ?? `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return [...players, { id: newId, name, score: 0 }];
}

export function renamePlayer(players, id, rawName) {
  const name = clean(rawName);
  if (!name) throw new Error('Name cannot be empty');
  assertUnique(players, name, id);
  return players.map((p) => (p.id === id ? { ...p, name } : p));
}

export function removePlayer(players, id) {
  return players.filter((p) => p.id !== id);
}
