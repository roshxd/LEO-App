"""
Generates random test cases with the Python engine as the reference.
The JavaScript test (frontend/tests/parity.test.js) checks it gets the same answers.

Run from backend/:  python tests/make_parity_cases.py
"""
import json
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import jellyfish  # noqa: E402
from leo.analysis import analyze, classify_pair  # noqa: E402
from leo.recommend import recommend  # noqa: E402
from leo.scoring import score_session  # noqa: E402
from leo.session_builder import load_bank  # noqa: E402

rng = random.Random(7)
bank = load_bank()
words = sorted({w for i in bank for w in i["target"].lower().split() if w.isalpha()})
extra = ["knight", "gnome", "school", "science", "xray", "judge", "chick", "which", "witch", "laugh", "though",
         "cough", "sugar", "city", "question", "thumb", "lamb", "bomb", "sign", "ghost", "whale", "wrist",
         "pneumonia", "aero", "edge", "nation", "special", "box", "yes", "toy", "zoo", "vase", "thick", "match"]
words += extra
alphabet = "abcdefghijklmnopqrstuvwxyz"


def mutate(w):
    k = rng.randint(0, 5)
    if k == 0 and len(w) > 1:
        return w[::-1]
    if k == 1:
        i = rng.randrange(len(w))
        return w[:i] + rng.choice("bdpqmwnu") + w[i + 1:]
    if k == 2 and len(w) > 2:
        i = rng.randrange(len(w))
        return w[:i] + w[i + 1:]
    if k == 3:
        i = rng.randrange(len(w) + 1)
        return w[:i] + rng.choice(alphabet) + w[i:]
    if k == 4:
        return rng.choice(words)
    return w.replace("ph", "f").replace("c", "k").replace("ee", "ea")


metaphone_cases = [{"w": w, "m": jellyfish.metaphone(w)} for w in words + [mutate(w) for w in words * 3]]
pair_cases = []
for _ in range(3000):
    e = rng.choice(words)
    o = mutate(e)
    pair_cases.append({"e": e, "o": o, "t": classify_pair(e, o)})

sentences = [i["target"] for i in bank if i["type"] in ("sentence", "ordering")]
sentence_cases = []
for _ in range(1500):
    s = rng.choice(sentences).lower().split()
    o = s[:]
    for _ in range(rng.randint(0, 3)):
        op = rng.randint(0, 3)
        if op == 0 and len(o) > 1:
            del o[rng.randrange(len(o))]
        elif op == 1:
            o.insert(rng.randrange(len(o) + 1), rng.choice(words))
        elif op == 2 and o:
            i = rng.randrange(len(o))
            o[i] = mutate(o[i])
        else:
            rng.shuffle(o)
    exp, obs = " ".join(s), " ".join(o)
    r = analyze(exp, obs)
    sentence_cases.append({"e": exp, "o": obs, "errors": r["errors"], "correct": r["correct"], "score": r["score"]})

session_cases = []
for _ in range(400):
    age = rng.randint(6, 12)
    responses = []
    plan = [("letter", "letter", 6), ("word", "word", 8), ("spelling", "spelling", 5),
            ("sentence", "sentence", 3), ("sentence", "ordering", 2)]
    for domain, kind, n in plan:
        for _ in range(n):
            if kind == "sentence":
                total = rng.randint(4, 8)
                correct = rng.randint(max(0, total - 4), total)
                errs = rng.sample(["reversal", "omission", "near_miss", "phonetic", "insertion"],
                                  k=min(total - correct, 3))
                responses.append({"domain": domain, "type": kind, "score": round(correct / total, 4),
                                  "errors": errs, "words_correct": correct,
                                  "seconds": round(rng.uniform(3, 12), 2)})
            else:
                ok = rng.random() < rng.uniform(0.3, 1.0)
                errs = [] if ok else [rng.choice(["reversal", "near_miss", "phonetic", "unrelated", "word_order"])]
                responses.append({"domain": domain, "type": kind, "score": 1.0 if ok else 0.0, "errors": errs})
    res = score_session(responses, age)
    recs = [r["id"] for r in recommend(res)]
    session_cases.append({"age": age, "responses": responses, "dri": res["dri"], "tier": res["tier"],
                          "wpm": res["reading_wpm"], "rev": res["reversal_rate"],
                          "domain": res["domain_scores"],
                          "top": [[f["key"], f["points"]] for f in res["top_factors"]], "recs": recs})

out = Path(__file__).resolve().parent.parent.parent / "frontend" / "tests" / "parity_cases.json"
out.write_text(json.dumps({"metaphone": metaphone_cases, "pairs": pair_cases,
                           "sentences": sentence_cases, "sessions": session_cases}))
print("wrote", out, len(metaphone_cases), len(pair_cases), len(sentence_cases), len(session_cases))
