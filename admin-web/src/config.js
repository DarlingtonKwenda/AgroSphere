export const API_URL = import.meta.env.DEV ? '' : window.location.origin;

export function parseJsonSafe(raw, fallback = []) {
  try {
    if (!raw) return fallback;
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return fallback;
  }
}