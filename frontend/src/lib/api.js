// Client for the Flask API (Report Section 5.3). Every call carries the
// Firebase ID token when Firebase is configured. When the backend is not
// running, the same engine runs in the browser so the app still works.
import { store, MODE } from './store.js';
import { scoreSession } from '../engine/scoring.js';
import { recommend } from '../engine/recommend.js';
import { getSettings } from './settings.js';

export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

async function headers(json = true) {
  const h = json ? { 'Content-Type': 'application/json' } : {};
  if (MODE === 'firebase' && store.idToken) {
    const token = await store.idToken();
    if (token) h.Authorization = `Bearer ${token}`;
  }
  return h;
}

let healthCache = null;
export async function health(force = false) {
  if (!API_URL) return { ok: false, reason: 'VITE_API_URL is not set' };
  if (healthCache && !force && Date.now() - healthCache.at < 30000) return healthCache.value;
  let value;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(`${API_URL}/api/health`, { signal: ctrl.signal });
    clearTimeout(t);
    value = res.ok ? await res.json() : { ok: false, reason: `HTTP ${res.status}` };
  } catch {
    value = { ok: false, reason: 'Backend not reachable' };
  }
  healthCache = { at: Date.now(), value };
  return value;
}

export async function transcribe(blob) {
  const form = new FormData();
  form.append('audio', blob, 'answer.webm');
  const res = await fetch(`${API_URL}/api/transcribe`, { method: 'POST', body: form, headers: await headers(false) });
  if (!res.ok) throw new Error(`Transcribe failed (${res.status})`);
  return res.json();
}

const camel = (r) => ({
  ...r,
  domainScores: r.domain_scores, errorCounts: r.error_counts, sentenceErrors: r.sentence_errors,
  wordErrors: r.word_errors, reversalRate: r.reversal_rate, readingWpm: r.reading_wpm,
  minWpm: r.min_wpm, ageBand: r.age_band, topFactors: r.top_factors, otherFactors: r.other_factors,
});

// POST /api/score, falling back to the browser engine
export async function scoreOnServerOrLocally(responses, age) {
  const useServer = getSettings().useServer !== false && (await health()).ok;
  if (useServer) {
    try {
      const res = await fetch(`${API_URL}/api/score`, {
        method: 'POST', headers: await headers(), body: JSON.stringify({ responses, age }),
      });
      if (res.ok) {
        const data = camel(await res.json());
        return { ...data, scoredBy: 'server' };
      }
    } catch { /* fall back */ }
  }
  const local = scoreSession(responses, age);
  return { ...local, recommendations: recommend(local), scoredBy: 'browser' };
}
