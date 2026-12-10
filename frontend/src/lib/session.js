// Response capture and feature extraction (Report Section 4.2.2).
// Every answer becomes a response record with the features in Table 4.2.
import { analyzeItem, similarity } from '../engine/analysis.js';
import { metaphone } from '../engine/metaphone.js';
import { scoreSession } from '../engine/scoring.js';
import { recommend } from '../engine/recommend.js';
import { ITEMS } from '../engine/sessionBuilder.js';

export const TYPE_LABELS = {
  letter: 'Letter recognition', word: 'Word reading', spelling: 'Spelling',
  sentence: 'Sentence reading', ordering: 'Sentence ordering',
};

export function observedText(item, answer) {
  if (item.type === 'letter') return answer.choice || '';
  if (item.type === 'ordering') return (answer.order || []).join(' ');
  return answer.text || '';
}

// meta: {seconds, confidence, source: 'server' | 'browser' | 'typed' | 'tap'}
export function makeResponse(item, answer, meta = {}, analysis = null) {
  const result = analysis || analyzeItem(item, answer);
  const observed = observedText(item, answer);
  const single = item.type === 'word' || item.type === 'spelling';
  const obsWord = observed.trim().toLowerCase();
  return {
    itemId: item.id,
    type: item.type,
    domain: item.domain,
    expected: item.target,
    observed,
    errors: result.errors,
    tokens: result.tokens,
    score: result.score,
    wordsCorrect: result.correct ?? (result.score ? 1 : 0),
    totalWords: result.total ?? 1,
    // Table 4.2 response level features
    editSimilarity: single && obsWord ? Math.round(similarity(item.target, obsWord) * 100) / 100 : null,
    phoneticMatch: single && obsWord ? (metaphone(item.target) === metaphone(obsWord) ? 1 : 0) : null,
    seconds: meta.seconds != null ? Math.round(meta.seconds * 100) / 100 : null,
    confidence: meta.confidence ?? null,
    source: meta.source || null,
    retried: !!meta.retried,
    at: meta.at || new Date().toISOString(),
  };
}

export function finishLocally(session, age) {
  const result = scoreSession(session.responses, age);
  return { ...result, recommendations: recommend(result) };
}

export const itemById = (id) => ITEMS.find((i) => i.id === id);
