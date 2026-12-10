"""Unit and API tests. Run from backend/:  python -m pytest -q"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import app  # noqa: E402
from leo.analysis import analyze, classify_letter, classify_pair  # noqa: E402
from leo.recommend import next_level, recommend, round_rewards  # noqa: E402
from leo.scoring import compute_dri, score_session  # noqa: E402
from leo.session_builder import build_session, load_bank  # noqa: E402


# Table 7.1 Sample responses from the representative learner
def test_table_7_1_error_types():
    assert classify_letter("d", "b") == "reversal"
    assert classify_pair("cat", "cat") == "correct"
    assert classify_pair("dog", "bog") == "reversal"
    assert classify_pair("ship", "sip") == "near_miss"
    assert classify_pair("was", "saw") == "reversal"
    assert classify_pair("phone", "fone") == "phonetic"
    r = analyze("The dog ran to the park", "the bog ran the park")
    assert r["errors"] == ["reversal", "omission"]
    assert (r["correct"], r["total"]) == (4, 6)


def test_section_4_2_4_rules():
    assert classify_pair("went", "want") == "phonetic"
    assert classify_pair("house", "horse") == "near_miss"
    assert classify_pair("cat", "elephant") == "unrelated"
    assert analyze("I like my cat", "I like cat my")["errors"] == ["word_order"]
    assert analyze("I like my cat", "I like my big cat")["errors"] == ["insertion"]


# Table 4.7 Sample explanation for an 8 year old
def test_table_4_7_dri_54():
    r = compute_dri({"letter": 66.7, "word": 62.5, "spelling": 40, "sentence": 50}, 8, 4 / 19, 42)
    assert r["dri"] == 54 and r["tier"] == "Moderate"
    assert [f["points"] for f in r["top_factors"]] == [17.5, 12.5, 8.0]
    assert r["top_factors"][0]["text"] == "Spelling needs the most practice"


def test_reversal_boost_only_from_age_8():
    young = compute_dri({"letter": 60, "word": 60, "spelling": 60, "sentence": 60}, 7, 0.3, 50)
    older = compute_dri({"letter": 75, "word": 75, "spelling": 75, "sentence": 75}, 8, 0.3, 70)
    assert young["dri"] == 0 and older["dri"] == 8


def test_tiers():
    assert compute_dri({"letter": 100, "word": 100, "spelling": 100, "sentence": 100}, 10, 0, 120)["tier"] == "Low"
    assert compute_dri({"letter": 0, "word": 0, "spelling": 0, "sentence": 0}, 10, 0.5, 10)["dri"] == 100


def test_recommendations_table_4_8():
    responses = (
        [{"domain": "letter", "type": "letter", "score": 1 if i < 4 else 0, "errors": [] if i < 4 else ["reversal"]} for i in range(6)]
        + [{"domain": "word", "type": "word", "score": 1 if i < 5 else 0, "errors": [] if i < 5 else ["reversal"]} for i in range(8)]
        + [{"domain": "spelling", "type": "spelling", "score": 1 if i < 2 else 0, "errors": [] if i < 2 else ["phonetic"]} for i in range(5)]
        + [{"domain": "sentence", "type": "sentence", "score": 0.5, "errors": ["omission"], "words_correct": 3, "seconds": 4.3} for _ in range(3)]
        + [{"domain": "sentence", "type": "ordering", "score": 1, "errors": []},
           {"domain": "sentence", "type": "ordering", "score": 0, "errors": ["word_order"]}]
    )
    result = score_session(responses, 8)
    assert result["dri"] == 54
    assert [g["name"] for g in recommend(result)] == ["Letter Detective", "Word Builder", "Sentence Train"]


def test_rewards_and_difficulty():
    assert round_rewards(5, 6, 6) == {"xp": 85, "stars": 2, "accuracy": 0.8333, "perfect": False}
    assert round_rewards(10, 10, 10)["stars"] == 3
    assert next_level(2, [0.8, 0.9]) == 3
    assert next_level(2, [0.4]) == 1
    assert next_level(2, [0.7]) == 2


def test_session_builder():
    assert len(load_bank()) == 420
    s = build_session(8, seed=3)
    kinds = [i["type"] for i in s["items"]]
    assert len(kinds) == 24
    assert kinds.count("letter") == 6 and kinds.count("word") == 8 and kinds.count("spelling") == 5
    assert kinds.count("sentence") + kinds.count("ordering") == 5
    used = {i["id"] for i in s["items"]}
    s2 = build_session(8, exclude_ids=used, seed=4)
    assert not used & {i["id"] for i in s2["items"]}


def test_api():
    c = app.test_client()
    assert c.get("/api/health").json["items"] == 420
    assert len(c.get("/api/session?age=9").json["items"]) == 24
    assert c.post("/api/analyze", json={"expected": "ship", "observed": "sip"}).json["errors"] == ["near_miss"]
    r = c.get("/api/recommend?letter=66.7&word=62.5&spelling=40&sentence=50&age=8&reversal_rate=0.21&wpm=42").json
    assert r[0]["id"] == "letter-detective"
    g = c.post("/api/game/round", json={"first_try_correct": 10, "correct": 10, "total": 10, "level": 2, "recent": [0.9]}).json
    assert g["next_level"] == 3
