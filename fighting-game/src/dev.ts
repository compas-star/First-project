// Service tools (free money, "до пика", recording a fight): hidden from players. Seven taps on the
// version line in the settings turn them on and off on this device.
const KEY = 'arena-dev-v1';
export const VERSION = '1.0';

export function isDev(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function toggleDev(): boolean {
  const on = !isDev();
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
  return on;
}
