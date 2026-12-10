"""
LEO experimental backend: adaptive error analysis and curated practice.

Runs next to the main backend on a different port and shares no code or data with it.

    pip install -r requirements.txt
    python app.py                     # http://localhost:5001  (playground page)

Endpoints (all JSON):
    GET  /api/v2/health
    GET  /api/v2/diagnostic?learner=ID&n=8      sentences chosen to test every skill family
    POST /api/v2/evaluate                       {"learner", "expected", "response", "mode"}
    GET  /api/v2/profile/<learner>              patterns, insights, mastery
    GET  /api/v2/practice/<learner>?k=5         curated sentences and drills
    POST /api/v2/reset/<learner>
    POST /api/v2/analyse                        {"expected", "response"}  (no learner, nothing saved)
"""
import os
import random

from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS

from leo_adaptive import __version__
from leo_adaptive.curator import diagnostic, practice_plan
from leo_adaptive.errors import analyse_attempt
from leo_adaptive.learner import Learner
from leo_adaptive.lexicon import LEXICON, SENTENCE_BANK

app = Flask(__name__, static_folder="static")
CORS(app, origins=os.environ.get("CORS_ORIGINS", "*").split(","))


def _profile_view(profile):
    """Drop the per-skill table from patterns to keep responses small."""
    out = {k: v for k, v in profile.items() if k != "skills"}
    out["skills_tested"] = len(profile["skills"])
    return out


@app.get("/")
def playground():
    return send_from_directory(app.static_folder, "playground.html")


@app.get("/api/v2/health")
def health():
    return jsonify(ok=True, engine="leo-adaptive", version=__version__,
                   words=len(LEXICON), bank_sentences=len(SENTENCE_BANK))


@app.get("/api/v2/diagnostic")
def get_diagnostic():
    learner = Learner.load(request.args.get("learner", "demo"))
    n = min(int(request.args.get("n", 8)), 20)
    return jsonify(sentences=diagnostic(n, random.Random(), exclude=learner.data["seen"]))


@app.post("/api/v2/analyse")
def analyse():
    body = request.get_json(force=True) or {}
    return jsonify(analyse_attempt(body.get("expected", ""), body.get("response", "")))


@app.post("/api/v2/evaluate")
def evaluate():
    body = request.get_json(force=True) or {}
    if not body.get("expected"):
        return jsonify(error="expected is required"), 400
    learner = Learner.load(body.get("learner", "demo"))
    result = learner.record(body["expected"], body.get("response", ""), body.get("mode", "assessment"))
    learner.save()
    return jsonify(result)


@app.get("/api/v2/profile/<learner_id>")
def profile(learner_id):
    return jsonify(_profile_view(Learner.load(learner_id).profile()))


@app.get("/api/v2/practice/<learner_id>")
def practice(learner_id):
    learner = Learner.load(learner_id)
    prof = learner.profile()
    k = min(int(request.args.get("k", 5)), 10)
    plan = practice_plan(prof, k=k, seen=learner.data["seen"], rng=random.Random())
    plan["insights"] = prof["insights"]
    return jsonify(plan)


@app.post("/api/v2/reset/<learner_id>")
def reset(learner_id):
    Learner.load(learner_id).reset()
    return jsonify(ok=True)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5001)), debug=True)
