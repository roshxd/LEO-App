// Speech capture, recognition and spoken instructions (Report Section 4.2.3).
//
// Three ways to get a transcript, picked in Settings (auto picks the first that works):
//   server   MediaRecorder -> Flask /api/transcribe -> Google Web Speech API (en-IN)
//   browser  the browser's own SpeechRecognition (Chrome, Edge), language en-IN
//   typed    a parent or tester types what the child said (testing and demos)
import { getSettings } from './settings.js';
import { health, transcribe } from './api.js';

export const MIN_CONFIDENCE = 0.5;
export const LIMITS = { word: 6, sentence: 12 }; // seconds (Table 4.4)

const BrowserRecognition = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
export const browserSpeechSupported = !!BrowserRecognition;
export const recorderSupported = typeof window !== 'undefined' && !!(navigator.mediaDevices && window.MediaRecorder);

export async function resolveSpeechMode() {
  const { speechMode } = getSettings();
  if (speechMode === 'typed') return 'typed';
  if (speechMode === 'browser') return browserSpeechSupported ? 'browser' : 'typed';
  if (speechMode === 'server') return (await health()).ok && recorderSupported ? 'server' : 'typed';
  const h = await health();
  if (h.ok && h.ffmpeg && recorderSupported) return 'server';
  if (browserSpeechSupported) return 'browser';
  return 'typed';
}

export async function checkMicrophone() {
  if (!navigator.mediaDevices?.getUserMedia) return false;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    return true;
  } catch {
    return false;
  }
}

// Starts listening and returns a controller with stop() and cancel().
//
//   onDone({ transcript, confidence, seconds, retry, heard })
//       transcript  what was recognised ('' when nothing was heard)
//       seconds     time from the first to the last sound of the voice, used for reading speed
//       retry       true when the recogniser was not confident (Table 4.4, below 0.5)
//       heard       false when the microphone picked up no voice at all
//   onError(message)   microphone blocked, no microphone, or no internet for recognition
//   onLevel(0..1)      live microphone level for the sound bars
//
// Listening stops by itself shortly after the child stops speaking, or when the
// child taps the mic again, or at the time limit (6 s words, 12 s sentences).
const SILENCE_AFTER_SPEECH = { word: 1300, sentence: 2000 };
const WAIT_FOR_SPEECH = { word: 6000, sentence: 8000 };

const BROWSER_ERRORS = {
  'not-allowed': 'Microphone permission is blocked. Click the lock icon in the address bar and allow the microphone.',
  'service-not-allowed': 'This browser does not allow speech recognition here. Use Chrome or Edge, or choose Typed answers in Settings.',
  'audio-capture': 'No microphone was found. Plug one in or check Windows sound settings.',
  network: 'Speech recognition needs an internet connection. Check the connection and try again.',
  'language-not-supported': 'Indian English speech recognition is not available in this browser.',
};

let audioCtx = null;

export function listen(mode, kind, onDone, onError, onLevel) {
  const limit = (LIMITS[kind] || 6) * 1000;
  const started = performance.now();
  let done = false;
  let stream = null;
  let raf = 0;
  let source = null;
  let firstVoice = null;
  let lastVoice = null;
  let rec = null;
  let recorder = null;
  const timers = [];

  const cleanup = () => {
    cancelAnimationFrame(raf);
    timers.forEach(clearTimeout);
    try { source?.disconnect(); } catch { /* ignore */ }
    stream?.getTracks().forEach((t) => t.stop());
    onLevel?.(0);
  };
  const fail = (msg) => {
    if (done) return;
    done = true;
    try { rec?.abort(); } catch { /* ignore */ }
    try { if (recorder?.state === 'recording') recorder.stop(); } catch { /* ignore */ }
    cleanup();
    onError?.(msg);
  };
  const deliver = (transcript, confidence) => {
    if (done) return;
    done = true;
    cleanup();
    const text = (transcript || '').replace(/\s+/g, ' ').trim();
    // Chrome often reports 0 confidence for a good result; treat that as unknown (0.6)
    const conf = text ? (confidence > 0 ? confidence : 0.6) : 0;
    const spoken = firstVoice != null ? Math.max(0.6, (lastVoice - firstVoice) / 1000 + 0.3) : (performance.now() - started) / 1000;
    onDone({
      transcript: text,
      confidence: Math.round(conf * 1000) / 1000,
      seconds: Math.round(spoken * 100) / 100,
      retry: !!text && conf < MIN_CONFIDENCE,
      heard: firstVoice != null,
    });
  };

  // Ask the recogniser to finish (it then delivers through its own callbacks)
  let stopping = false;
  const stop = () => {
    if (done || stopping) return;
    stopping = true;
    if (rec) { try { rec.stop(); } catch { deliver('', 0); } }
    else if (recorder?.state === 'recording') recorder.stop();
    else deliver('', 0);
    // Safety net: if the recogniser or the server never answers, finish anyway
    timers.push(setTimeout(() => (rec ? deliver(partial(), finalConf()) : fail('The LEO server took too long to answer. Please try again.')), rec ? 4000 : 20000));
  };

  // Live microphone level, voice detection and auto stop on silence
  function startMeter(s) {
    stream = s;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      source = audioCtx.createMediaStreamSource(s);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      let floor = 0.01;
      const tick = () => {
        if (done) return;
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        const now = performance.now();
        if (now - started < 400) floor = Math.max(floor * 0.9, rms); // learn the room noise
        // capped, so a child who starts reading instantly is not mistaken for room noise
        const threshold = Math.min(0.06, Math.max(0.03, floor * 2.5));
        if (rms > threshold) { if (firstVoice == null) firstVoice = now; lastVoice = now; }
        onLevel?.(Math.min(1, rms / 0.18));
        if (!stopping) {
          if (lastVoice != null && now - lastVoice > SILENCE_AFTER_SPEECH[kind]) stop();
          else if (firstVoice == null && now - started > WAIT_FOR_SPEECH[kind]) stop();
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    } catch { /* meter is optional */ }
  }

  // Browser recognition state
  const finals = [];
  const confs = [];
  let interim = '';
  const partial = () => `${finals.join(' ')} ${interim}`.trim();
  const finalConf = () => (confs.length && !interim ? confs.reduce((a, b) => a + b, 0) / confs.length : 0);

  timers.push(setTimeout(stop, limit));

  navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    .then((s) => {
      if (done) { s.getTracks().forEach((t) => t.stop()); return; }
      startMeter(s);

      if (mode === 'browser') {
        rec = new BrowserRecognition();
        rec.lang = 'en-IN';
        rec.continuous = true;        // keep listening through short pauses
        rec.interimResults = true;    // keep words even if the child taps stop early
        rec.maxAlternatives = 1;
        rec.onresult = (e) => {
          interim = '';
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const r = e.results[i];
            if (r.isFinal) { finals.push(r[0].transcript); confs.push(r[0].confidence); }
            else interim += ` ${r[0].transcript}`;
          }
          if (firstVoice == null) firstVoice = performance.now();
          lastVoice = performance.now();
        };
        rec.onerror = (e) => {
          if (e.error === 'no-speech' || e.error === 'aborted') return;
          fail(BROWSER_ERRORS[e.error] || `Speech recognition error: ${e.error}`);
        };
        rec.onend = () => deliver(partial(), finalConf());
        try { rec.start(); } catch (err) { fail(`Could not start speech recognition: ${err.message}`); }
        return;
      }

      // server: record WebM and send it to the Flask backend
      const chunks = [];
      recorder = new MediaRecorder(s);
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.onstop = async () => {
        if (done) return;
        if (firstVoice == null) { deliver('', 0); return; } // nothing to send
        try {
          const r = await transcribe(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
          deliver(r.transcript || '', r.confidence || 0);
        } catch {
          fail('Could not reach the LEO server. Check that python app.py is running, or switch Speech input in Settings.');
        }
      };
      recorder.start();
    })
    .catch((err) => fail(err?.name === 'NotFoundError' ? BROWSER_ERRORS['audio-capture'] : BROWSER_ERRORS['not-allowed']));

  return {
    stop,
    cancel: () => {
      done = true;
      try { rec?.abort(); } catch { /* ignore */ }
      try { if (recorder?.state === 'recording') recorder.stop(); } catch { /* ignore */ }
      cleanup();
    },
  };
}

/* ------------------------------------------------------------- speaking */

let voice = null;
function pickVoice() {
  if (voice || !window.speechSynthesis) return voice;
  const voices = window.speechSynthesis.getVoices();
  voice = voices.find((v) => v.lang === 'en-IN') || voices.find((v) => v.lang?.startsWith('en-GB'))
    || voices.find((v) => v.lang?.startsWith('en')) || null;
  return voice;
}
if (typeof window !== 'undefined' && window.speechSynthesis) {
  window.speechSynthesis.onvoiceschanged = () => { voice = null; pickVoice(); };
}

export function say(text, { force = false, rate } = {}) {
  if (!window.speechSynthesis) return;
  if (!force && !getSettings().audioInstructions) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const v = pickVoice();
  if (v) u.voice = v;
  u.lang = v?.lang || 'en-IN';
  u.rate = rate || getSettings().voiceRate;
  u.pitch = 1.05;
  window.speechSynthesis.speak(u);
}
export const stopSpeaking = () => window.speechSynthesis?.cancel();

// Short sound that confirms an answer was received (Report 7.4)
let ctx = null;
export function chime(kind = 'ok') {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const notes = kind === 'ok' ? [660, 880] : kind === 'win' ? [523, 659, 784, 1046] : [330];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      const t = ctx.currentTime + i * 0.09;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.25);
    });
  } catch { /* audio not available */ }
}
