"""
Age aware scoring, Dyslexia Risk Indicator and explanation
(Report Sections 4.2.5 and 4.2.6).

    performance = 0.20 x letter + 0.30 x word + 0.25 x spelling + 0.25 x sentence
    gap         = max(0, expected_score(age) - performance)
    boost       = 8 if reversal_rate >= 0.15 and age >= 8
                + 5 if reading_wpm < minimum_wpm(age)
    DRI         = min(round(2 x gap + boost), 100)
"""
import math
from collections import Counter


def round_half_up(x, digits=0):
    """Same rounding as the browser engine (Math.floor(x + 0.5))."""
    f = 10 ** digits
    value = math.floor(x * f + 0.5) / f
    return int(value) if digits == 0 else value

WEIGHTS = {"letter": 0.20, "word": 0.30, "spelling": 0.25, "sentence": 0.25}
DOMAINS = ["letter", "word", "spelling", "sentence"]
DOMAIN_LABELS = {
    "letter": "Letter recognition",
    "word": "Word reading",
    "spelling": "Spelling",
    "sentence": "Sentence reading",
}

# Table 4.5
AGE_BANDS = [
    {"band": "6-7", "min_age": 6, "max_age": 7, "expected": 60, "min_wpm": 40},
    {"band": "8-9", "min_age": 8, "max_age": 9, "expected": 75, "min_wpm": 60},
    {"band": "10-12", "min_age": 10, "max_age": 12, "expected": 88, "min_wpm": 80},
]

REVERSAL_THRESHOLD = 0.15
REVERSAL_BOOST = 8
SPEED_BOOST = 5

# Table 4.6
TIERS = [
    {"name": "Low", "min": 0, "max": 24, "action": "On track. Continue regular reading practice."},
    {"name": "Mild", "min": 25, "max": 49, "action": "Targeted practice in the weak area for two to three weeks."},
    {"name": "Moderate", "min": 50, "max": 74, "action": "Structured daily practice and a review with the class teacher are suggested."},
    {"name": "High", "min": 75, "max": 100, "action": "Please consult a qualified professional for a full assessment."},
]

# Plain language phrases (Table 4.7)
PHRASES = {
    "spelling": ("Spelling needs the most practice", "Spelling needs more practice", "Spelling is a strength"),
    "sentence": ("Reading short sentences is difficult", "Reading short sentences is difficult", "Reads short sentences well"),
    "word": ("Reading single words needs the most practice", "Reading single words needs practice", "Reads single words well"),
    "letter": ("Recognising letters needs the most practice", "Recognising letters needs practice", "Knows letters well"),
    "reversal": ("Often mixes up letters like b and d",) * 2 + ("",),
    "speed": ("Reads slower than expected for this age",) * 2 + ("",),
}
SHORT_LABELS = {
    "spelling": "spelling", "sentence": "sentence reading", "word": "word reading",
    "letter": "letter recognition", "reversal": "letter reversals", "speed": "slow reading speed",
}


def age_band(age):
    age = int(age)
    for band in AGE_BANDS:
        if band["min_age"] <= age <= band["max_age"]:
            return band
    return AGE_BANDS[0] if age < 6 else AGE_BANDS[-1]


def tier_for(dri):
    for tier in TIERS:
        if tier["min"] <= dri <= tier["max"]:
            return tier
    return TIERS[-1]


def summarise_responses(responses):
    """
    responses: list of {"domain", "type", "score", "errors", "words_correct", "seconds"}
    Returns domain scores, error counts, reversal rate and reading speed.
    """
    by_domain = {d: [] for d in DOMAINS}
    errors = Counter()
    sentence_errors = Counter()
    word_errors = Counter()
    reading_words, reading_seconds = 0, 0.0

    for r in responses:
        by_domain[r["domain"]].append(r["score"])
        for e in r.get("errors", []):
            errors[e] += 1
            if r["domain"] == "sentence":
                sentence_errors[e] += 1
            if r["domain"] == "word":
                word_errors[e] += 1
        if r.get("type") == "sentence" and r.get("seconds"):
            reading_words += r.get("words_correct", 0)
            reading_seconds += r["seconds"]

    domain_scores = {
        d: round_half_up(100 * sum(v) / len(v), 1) if v else None for d, v in by_domain.items()
    }
    reading_items = sum(len(by_domain[d]) for d in ("letter", "word", "sentence"))
    reversal_rate = errors["reversal"] / reading_items if reading_items else 0.0
    wpm = round_half_up(reading_words / (reading_seconds / 60)) if reading_seconds > 0 else None

    return {
        "domain_scores": domain_scores,
        "error_counts": dict(errors),
        "sentence_errors": dict(sentence_errors),
        "word_errors": dict(word_errors),
        "reversal_rate": round_half_up(reversal_rate, 4),
        "reading_wpm": wpm,
        "items": len(responses),
    }


def compute_dri(domain_scores, age, reversal_rate, reading_wpm):
    band = age_band(age)
    expected = band["expected"]
    scores = {d: (domain_scores.get(d) if domain_scores.get(d) is not None else expected) for d in DOMAINS}

    performance = sum(WEIGHTS[d] * scores[d] for d in DOMAINS)
    gap = max(0.0, expected - performance)

    reversal_flag = reversal_rate >= REVERSAL_THRESHOLD and int(age) >= 8
    speed_flag = reading_wpm is not None and reading_wpm < band["min_wpm"]
    boost = (REVERSAL_BOOST if reversal_flag else 0) + (SPEED_BOOST if speed_flag else 0)

    dri = min(round_half_up(2 * gap + boost), 100)

    # Explanation: each domain contributes weight x 2 x shortfall
    factors = []
    for d in DOMAINS:
        factors.append({
            "key": d,
            "label": DOMAIN_LABELS[d],
            "points": round_half_up(WEIGHTS[d] * 2 * (expected - scores[d]), 1),
            "detail": f"{scores[d]:g}% against expected {expected}%",
        })
    if reversal_flag:
        factors.append({"key": "reversal", "label": "Letter reversals", "points": float(REVERSAL_BOOST),
                        "detail": f"Reversals in {round(reversal_rate * 100)}% of reading items"})
    if speed_flag:
        factors.append({"key": "speed", "label": "Reading speed", "points": float(SPEED_BOOST),
                        "detail": f"{reading_wpm} WPM against {band['min_wpm']} WPM expected"})

    factors.sort(key=lambda f: f["points"], reverse=True)
    concerns = [f for f in factors if f["points"] > 0]
    for rank, f in enumerate(concerns):
        f["text"] = PHRASES[f["key"]][0 if rank == 0 else 1]
    strengths = [f for f in factors if f["points"] < 0]
    for f in strengths:
        f["text"] = PHRASES[f["key"]][2]

    tier = tier_for(dri)
    return {
        "dri": dri,
        "tier": tier["name"],
        "action": tier["action"],
        "performance": round(performance, 2),
        "expected": expected,
        "min_wpm": band["min_wpm"],
        "age_band": band["band"],
        "gap": round(gap, 2),
        "boost": boost,
        "top_factors": concerns[:3],
        "other_factors": [{"key": f["key"], "label": SHORT_LABELS[f["key"]], "points": f["points"]}
                          for f in concerns[3:]],
        "strengths": strengths,
    }


def score_session(responses, age):
    summary = summarise_responses(responses)
    result = compute_dri(summary["domain_scores"], age, summary["reversal_rate"], summary["reading_wpm"])
    result.update(summary)
    return result
