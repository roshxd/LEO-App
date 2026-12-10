// Per device settings (speech input, audio instructions). Stored in the
// browser because they describe this device, not the child.
const KEY = 'leo-settings-v1';
const DEFAULTS = {
  speechMode: 'auto',        // auto | server | browser | typed
  audioInstructions: true,   // spoken instructions for children who cannot read yet
  useServer: true,           // score on the Flask backend when it is reachable
  voiceRate: 0.85,
};

let cache = null;
export function getSettings() {
  if (cache) return cache;
  try { cache = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { cache = { ...DEFAULTS }; }
  return cache;
}
export function setSettings(patch) {
  cache = { ...getSettings(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* memory only */ }
  return cache;
}
