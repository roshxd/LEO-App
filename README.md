# LEO: AI Based Dyslexia Detection and Learning System

LEO is a web app for children aged 6 to 12. A child reads letters, words and sentences aloud, spells words and puts words in order. LEO finds the kind of mistake made, gives an age adjusted Dyslexia Risk Indicator (DRI) from 0 to 100, explains the result to the parent in plain language, and recommends practice games.

LEO is a screening and learning support tool. It does not replace assessment by a qualified professional.

---

## 1. Run it on your laptop (Windows)

You need **Node.js 18 or newer** and **Python 3.10 or newer**.

### Step 1: Start the frontend (the app)

Open a terminal in the `frontend` folder:

```
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** in Chrome.

This is enough to use the whole app. Without the backend, LEO runs the same analysis engine inside the browser.

### Step 2: Start the backend (Flask API)

Open a second terminal in the `backend` folder:

```
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

The API runs on **http://localhost:5000**. Check it at http://localhost:5000/api/health.

For server speech recognition you also need **FFmpeg** on your PATH (download from ffmpeg.org, then restart the terminal).

To connect the frontend to the backend, copy `frontend/.env.example` to `frontend/.env` and keep this line:

```
VITE_API_URL=http://localhost:5000
```

Restart `npm run dev` after changing `.env`. **Settings → LEO server** shows whether the app can reach the backend.

### Demo account

The sign in page fills in a demo parent account:

| Email | Password |
|---|---|
| priya.parent@gmail.com | readwithleo |

It has two children. **Aarav (8, Class 3)** has three sessions that follow the report's walkthrough in Chapter 7:

* Session 1: DRI **54, Moderate**, with the 17 errors listed in Table 7.2 (4 reversals, 4 near misses, 4 omissions, 3 sound alike, 1 word order, 1 unrelated). The explanation shows +17.5, +12.5 and +8.0 points, as in Table 4.7.
* The DRI falls **54 → 48 → 43** and reading speed rises **42 → 46 → 51 WPM**.
* 26 practice rounds, the First Session and 7 day streak badges.

**Diya (6, Class 1)** has one session.

To start fresh, use **Create a parent account**. **Settings → Reset the demo account** restores the demo data.

---

## 2. Speech input

Choose this in **Settings → Speech input**.

| Mode | How it works | When to use |
|---|---|---|
| Automatic | LEO server if it is running with FFmpeg, otherwise Browser | Default |
| LEO server | Browser records WebM audio → Flask converts it to 16 kHz mono WAV → Google Web Speech API (en-IN) | Matches the report exactly |
| Browser | Chrome or Edge built in speech recognition, en-IN | No backend needed |
| Typed answers | A parent types what the child read aloud | Testing, viva demos, noisy rooms |

If the recogniser's confidence is below 0.5 or nothing is heard, the child is asked to try once more instead of being marked wrong (Table 4.4).

**Tip for the viva:** speech recognisers tend to "correct" a child's misreading into the right word. To show error classification reliably, switch to **Typed answers** and type the misreadings from Table 7.1 (for example `sip` for ship, `bog` for dog, `saw` for was, `fone` for phone).

---

## 3. Where each part of the report lives in the code

| Report section | What it does | Code |
|---|---|---|
| 4.2.1 Item bank and session builder | 420 items (60 letter, 140 word, 100 spelling, 70 sentence, 50 ordering) in 3 bands; 24 item sessions (6, 8, 5, 5); no repeats from the last two sessions | `tools/build_item_bank.py`, `backend/leo/session_builder.py`, `frontend/src/engine/sessionBuilder.js` |
| 4.2.2 Response capture and features | error_type, edit_similarity, phonetic_match, response_time, asr_confidence for every answer | `frontend/src/lib/session.js` |
| 4.2.3 Speech recognition | MediaRecorder, pydub + FFmpeg, SpeechRecognition (en-IN), confidence check, temp audio deleted | `backend/leo/speech.py`, `frontend/src/lib/speech.js` |
| 4.2.4 NLP error analysis | difflib SequenceMatcher alignment; reversal → sound alike (Metaphone) → near miss (Levenshtein ≥ 0.5) → unrelated; omission, insertion, word order | `backend/leo/analysis.py`, `frontend/src/engine/analysis.js` |
| 4.2.5 Age aware scoring and DRI | weights 0.20 / 0.30 / 0.25 / 0.25; expected 60 / 75 / 88%; +8 reversal boost from age 8; +5 slow reading boost; four tiers | `backend/leo/scoring.py`, `frontend/src/engine/scoring.js` |
| 4.2.6 Explainable summary | each factor's points, top three in plain language, strengths | same files as 4.2.5 |
| 4.2.7 Adaptive learning and games | Table 4.8 rules; level up after two rounds ≥ 80%, down below 50%; 10 XP + 5 first try; stars at 60/80/95%; badge after 5 perfect rounds | `backend/leo/recommend.py`, `frontend/src/engine/recommend.js`, `frontend/src/pages/Game.jsx` |
| 4.2.8 Parent dashboard | gauge, skill bars vs expected score, error patterns, DRI trend, practice summary, focus for the week | `frontend/src/pages/Dashboard.jsx`, `Result.jsx` |
| 3.3 Reliability | each answer is saved as soon as it is analysed; unfinished sessions can be resumed | `frontend/src/pages/Assessment.jsx` |
| 3.3 Privacy (DPDP Act 2023) | parental consent at sign up, no raw audio stored, download and delete all data | `SignIn.jsx`, `Settings.jsx`, `firebase/firestore.rules` |

### Screens (Chapter 7)

| Report figure | Route |
|---|---|
| 7.1 Sign in | `/signin` |
| 7.2 Child profile and session start | `/children` |
| 7.3 Letter and word reading | `/assessment` (items 1 to 14) |
| 7.4 Spelling and sentence activities | `/assessment` (items 15 to 24) |
| 7.5 Result and explanation | `/results/:id` (with Print summary) |
| 7.6 Practice games | `/practice`, `/practice/letter-detective` and four more games |
| 7.7 Parent dashboard | `/dashboard` |

---

## 4. API (Flask)

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/health` | Status, item count, FFmpeg found, auth mode |
| GET | `/api/session?age=8&exclude=W001,S004` | Build a 24 item session |
| POST | `/api/transcribe` | Form field `audio` → `{transcript, confidence, retry}` |
| POST | `/api/analyze` | `{expected, observed}` or `{item, answer}` → labelled errors |
| POST | `/api/score` | `{responses, age}` → domain scores, DRI, tier, explanation, recommendations |
| GET / POST | `/api/recommend` | Domain scores → practice games |
| POST | `/api/game/round` | Round result → XP, stars, next level |

Example:

```
curl -X POST http://localhost:5000/api/analyze -H "Content-Type: application/json" -d "{\"expected\":\"The dog ran to the park\",\"observed\":\"the bog ran the park\"}"
```

---

## 5. Firebase (optional)

Without Firebase, data stays in the browser (local mode). To use Firebase Authentication and Cloud Firestore as in the report:

1. Create a project at console.firebase.google.com.
2. **Authentication**: enable Email/Password and Google.
3. **Firestore Database**: create a database, then paste `firebase/firestore.rules` into the Rules tab.
4. **Project settings → Your apps → Web app**: copy the config values into `frontend/.env` (`VITE_FIREBASE_API_KEY` and the others).
5. For backend token checks: **Project settings → Service accounts → Generate new private key**, save the JSON in `backend/`, and set `FIREBASE_CREDENTIALS=serviceAccount.json` before `python app.py`.

Firestore layout:

```
users/{uid}                                   parent profile and consent date
users/{uid}/children/{childId}                child profile and practice progress
users/{uid}/children/{childId}/sessions/{id}  sessions with every response
users/{uid}/children/{childId}/rounds/{id}    practice rounds
```

---

## 6. Tests

```
cd backend
python -m pytest -q                 # 9 tests: Table 7.1, Table 4.7 (DRI 54), Table 4.8, session builder, API

python tests/make_parity_cases.py   # creates 6,144 random cases with the Python engine
cd ../frontend
npm test                            # browser engine must match Python on every case
```

---

## 7. Deploy (as in Section 5.1.3)

* **Backend on Render**: new Web Service from the `backend` folder, build `pip install -r requirements.txt`, start `gunicorn app:app`. Add FFmpeg with a Render native environment or Docker.
* **Frontend on Firebase Hosting**: `cd frontend && npm run build`, then `cd ../firebase && firebase deploy`.

---

## 8. Things to know

* **Practice games are built in React, not Unity.** The report (Sections 3.7, 4.2.7, 5.1.2) says Unity WebGL. The five games here (Letter Detective, Sound Safari, Word Builder, Sentence Train, Read Along) follow the same rules but run as normal web pages, so there is no Unity build to install. Either update those report lines to "React", or build the games in Unity later and embed them with `react-unity-webgl`.
* The scoring weights and thresholds are design parameters of this prototype, not clinically validated norms (as the report says in 4.2.5).
* In Typed answer mode, sentence reading speed is not measured, because typing time is not reading time.
* Item pictures use emoji, so they look slightly different on Windows, Android and Mac.

## Folder structure

```
leo-app/
  frontend/            React 18 + Vite + Tailwind + Recharts
    src/engine/        analysis, Metaphone, difflib port, scoring, recommendations, session builder
    src/lib/           data store (local / Firebase), speech, API client, demo data
    src/pages/         one file per screen
    src/games/         game questions and scenes
    tests/             parity test against the Python engine
  backend/             Flask API
    leo/               analysis, scoring, recommend, session builder, speech, auth
    data/              item_bank.json
    tests/
  firebase/            Firestore rules and hosting config
  tools/               item bank generator
```
