"""
NLP based error analysis (Report Section 4.2.4 and 5.2.2).

Every answer is compared with the expected response. Both texts are
normalised and tokenised, aligned with difflib.SequenceMatcher, and every
replaced word pair is classified with three ordered rules:

    1. Reversal      - word written backwards (was -> saw) or one confusable
                       letter swapped (b/d, p/q mirror images, m/w, n/u inversions)
    2. Sound alike   - same Metaphone code (phone -> fone)
    3. Near miss     - Levenshtein similarity of at least 0.5 (ship -> sip)
    4. Unrelated     - anything else

Deleted words are omissions, inserted words are insertions, and the same
words in a different order is a word order error.
"""
from difflib import SequenceMatcher

import jellyfish
from nltk.tokenize import RegexpTokenizer

NEAR_MISS_THRESHOLD = 0.5

# Confusable letter pairs used inside words (Section 5.4.2)
CONFUSABLE_PAIRS = {
    frozenset("bd"), frozenset("pq"),   # mirror images
    frozenset("mw"), frozenset("nu"),   # inversions
}

# Single letter recognition tasks: any member of the same group is a reversal
CONFUSABLE_GROUPS = [set("bdpq"), set("mw"), set("nu")]

ERROR_TYPES = [
    "reversal", "near_miss", "phonetic", "omission",
    "insertion", "word_order", "unrelated",
]

_tokenizer = RegexpTokenizer(r"[a-z]+(?:'[a-z]+)?")


def normalise(text):
    """Lower case, strip punctuation and extra spaces, split into word tokens."""
    return _tokenizer.tokenize((text or "").lower())


def similarity(expected, observed):
    """similarity = 1 - levenshtein(e, o) / max(len(e), len(o))"""
    longest = max(len(expected), len(observed))
    if longest == 0:
        return 1.0
    return 1 - jellyfish.levenshtein_distance(expected, observed) / longest


def is_reversal(expected, observed):
    if len(expected) > 1 and observed == expected[::-1] and observed != expected:
        return True
    if len(expected) != len(observed):
        return False
    diffs = [(e, o) for e, o in zip(expected, observed) if e != o]
    return len(diffs) == 1 and frozenset(diffs[0]) in CONFUSABLE_PAIRS


def classify_pair(expected, observed):
    """Classify one expected word against one observed word."""
    if expected == observed:
        return "correct"
    if is_reversal(expected, observed):
        return "reversal"
    code_e, code_o = jellyfish.metaphone(expected), jellyfish.metaphone(observed)
    if code_e and code_e == code_o:
        return "phonetic"
    if similarity(expected, observed) >= NEAR_MISS_THRESHOLD:
        return "near_miss"
    return "unrelated"


def classify_letter(expected, chosen):
    """Letter recognition: the child tapped `chosen` when asked for `expected`."""
    expected, chosen = (expected or "").lower(), (chosen or "").lower()
    if expected == chosen:
        return "correct"
    for group in CONFUSABLE_GROUPS:
        if expected in group and chosen in group:
            return "reversal"
    return "unrelated"


def analyze(expected_text, observed_text):
    """
    Align expected and observed text and label every word.

    Returns a dict with:
        tokens    list of {expected, observed, type}
        errors    list of error types (one entry per error)
        correct   number of expected words read correctly
        total     number of expected words
        score     correct / total (partial credit for sentences)
    """
    exp = normalise(expected_text)
    obs = normalise(observed_text)
    tokens = []

    if not exp:
        return {"tokens": [], "errors": [], "correct": 0, "total": 0, "score": 0.0}

    # Same words, different order -> one word order error
    if exp != obs and len(exp) > 1 and sorted(exp) == sorted(obs):
        tokens = [{"expected": e, "observed": o, "type": "correct" if e == o else "word_order"}
                  for e, o in zip(exp, obs)]
        correct = sum(1 for t in tokens if t["type"] == "correct")
        return {"tokens": tokens, "errors": ["word_order"], "correct": correct,
                "total": len(exp), "score": 0.0, "word_order": True}

    matcher = SequenceMatcher(None, exp, obs, autojunk=False)
    for op, i1, i2, j1, j2 in matcher.get_opcodes():
        if op == "equal":
            for e in exp[i1:i2]:
                tokens.append({"expected": e, "observed": e, "type": "correct"})
        elif op == "delete":
            for e in exp[i1:i2]:
                tokens.append({"expected": e, "observed": None, "type": "omission"})
        elif op == "insert":
            for o in obs[j1:j2]:
                tokens.append({"expected": None, "observed": o, "type": "insertion"})
        else:  # replace
            e_part, o_part = exp[i1:i2], obs[j1:j2]
            for k in range(max(len(e_part), len(o_part))):
                e = e_part[k] if k < len(e_part) else None
                o = o_part[k] if k < len(o_part) else None
                if e is None:
                    kind = "insertion"
                elif o is None:
                    kind = "omission"
                else:
                    kind = classify_pair(e, o)
                tokens.append({"expected": e, "observed": o, "type": kind})

    errors = [t["type"] for t in tokens if t["type"] != "correct"]
    correct = sum(1 for t in tokens if t["type"] == "correct")
    return {
        "tokens": tokens,
        "errors": errors,
        "correct": correct,
        "total": len(exp),
        "score": round(correct / len(exp), 4),
    }


def analyze_item(item, answer):
    """
    Score one assessment item.

    item:   {"id", "type": letter|word|spelling|sentence|ordering, "target", ...}
    answer: {"text": str} or {"choice": str} or {"order": [str, ...]}
    """
    kind = item["type"]
    if kind == "letter":
        label = classify_letter(item["target"], answer.get("choice", ""))
        return {"score": 1.0 if label == "correct" else 0.0,
                "errors": [] if label == "correct" else [label],
                "tokens": [{"expected": item["target"], "observed": answer.get("choice"), "type": label}]}
    if kind == "ordering":
        observed = " ".join(answer.get("order", []))
        result = analyze(item["target"], observed)
        result["score"] = 1.0 if not result["errors"] else 0.0
        return result
    result = analyze(item["target"], answer.get("text", ""))
    if kind == "word" and result["correct"] == result["total"]:
        # The word was read correctly. Extra words picked up by the
        # recogniser ("a ship") are not the child's reading error.
        result["errors"] = []
    if kind in ("word", "spelling"):
        result["score"] = 1.0 if not result["errors"] else 0.0
    return result
