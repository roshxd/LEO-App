"""
LEO Flask API (Report Section 4.1 Processing Layer and 5.3).

    GET  /api/health          service status
    GET  /api/session         build a 24 item session for a child
    POST /api/transcribe      audio -> transcript + confidence
    POST /api/analyze         expected vs observed -> labelled errors
    POST /api/score           session responses -> domain scores, DRI, tier, explanation
    GET  /api/recommend       domain scores -> practice games  (POST also accepted)
    POST /api/game/round      round result -> XP, stars, next difficulty

Run:  python app.py          (http://localhost:5000)
"""
import os
import shutil

from flask import Flask, jsonify, request
from flask_cors import CORS

from leo.analysis import analyze, analyze_item
from leo.auth import auth_mode, require_auth
from leo.recommend import next_level, recommend, round_rewards
from leo.scoring import score_session, summarise_responses, compute_dri
from leo.session_builder import build_session, load_bank

app = Flask(__name__)
CORS(app, origins=os.environ.get("CORS_ORIGINS", "*").split(","))
app.config["MAX_CONTENT_LENGTH"] = 5 * 1024 * 1024  # 5 MB audio limit


def _responses_from_body(body):
    """Accept camelCase from the React app as well as snake_case."""
    out = []
    for r in body.get("responses", []):
        out.append({
            "domain": r["domain"],
            "type": r.get("type"),
            "score": float(r.get("score", 0)),
            "errors": r.get("errors", []),
            "words_correct": r.get("words_correct", r.get("wordsCorrect", 0)),
            "seconds": r.get("seconds"),
        })
    return out


@app.get("/api/health")
def health():
    return jsonify({
        "ok": True,
        "items": len(load_bank()),
        "ffmpeg": shutil.which("ffmpeg") is not None,
        "auth": auth_mode(),
    })


@app.get("/api/session")
@require_auth
def session():
    age = int(request.args.get("age", 8))
    exclude = [x for x in request.args.get("exclude", "").split(",") if x]
    return jsonify(build_session(age, exclude))


@app.post("/api/transcribe")
@require_auth
def transcribe():
    if "audio" not in request.files:
        return jsonify({"error": "Send the recording as form field 'audio'"}), 400
    if shutil.which("ffmpeg") is None:
        return jsonify({"error": "FFmpeg is not installed on the server"}), 503
    from leo.speech import transcribe_upload

    try:
        return jsonify(transcribe_upload(request.files["audio"]))
    except Exception as exc:  # noqa: BLE001
        # Network failure or a bad recording. The child is asked to try again.
        return jsonify({"transcript": "", "confidence": 0.0, "retry": True, "error": str(exc)})


@app.post("/api/analyze")
@require_auth
def analyze_route():
    body = request.get_json(force=True)
    if "item" in body:
        return jsonify(analyze_item(body["item"], body.get("answer", {})))
    return jsonify(analyze(body.get("expected", ""), body.get("observed", "")))


@app.post("/api/score")
@require_auth
def score():
    body = request.get_json(force=True)
    result = score_session(_responses_from_body(body), int(body.get("age", 8)))
    result["recommendations"] = recommend(result)
    return jsonify(result)


@app.route("/api/recommend", methods=["GET", "POST"])
@require_auth
def recommend_route():
    if request.method == "POST":
        result = request.get_json(force=True)
        if "responses" in result:
            result = score_session(_responses_from_body(result), int(result.get("age", 8)))
        return jsonify(recommend(result))
    a = request.args
    domain_scores = {d: float(a[d]) for d in ("letter", "word", "spelling", "sentence") if d in a}
    wpm = int(a["wpm"]) if "wpm" in a else None
    result = compute_dri(domain_scores, int(a.get("age", 8)), float(a.get("reversal_rate", 0)), wpm)
    result.update({"domain_scores": domain_scores, "reversal_rate": float(a.get("reversal_rate", 0)),
                   "reading_wpm": wpm})
    return jsonify(recommend(result))


@app.post("/api/game/round")
@require_auth
def game_round():
    b = request.get_json(force=True)
    rewards = round_rewards(int(b["first_try_correct"]), int(b["correct"]), int(b["total"]))
    recent = list(b.get("recent", [])) + [rewards["accuracy"]]
    rewards["next_level"] = next_level(int(b.get("level", 1)), recent)
    return jsonify(rewards)


@app.errorhandler(Exception)
def on_error(exc):
    code = getattr(exc, "code", 500)
    return jsonify({"error": str(exc)}), code if isinstance(code, int) else 500


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=True)
