/** localStorage wrapper that never throws (private mode, quota, corrupt JSON). */
export function load(key, storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function save(key, value, storage = globalThis.localStorage) {
  try {
    storage?.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function clear(key, storage = globalThis.localStorage) {
  try {
    storage?.removeItem(key);
  } catch {
    /* ignore */
  }
}
