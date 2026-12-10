"""
Adaptive recommendation and difficulty rules (Report Section 4.2.7, Table 4.8).

Rules are checked in order. A high reversal rate comes first because letter
confusions affect every reading and spelling task, then the weakest domain,
then sentence errors, then reading speed.
"""

GAMES = {
    "letter-detective": {"name": "Letter Detective", "skill": "b, d, p, q practice", "domain": "letter",
                         "practises": "Telling b, d, p, q and similar letters apart"},
    "sound-safari": {"name": "Sound Safari", "skill": "Letters and sounds", "domain": "word",
                     "practises": "Matching letters and letter groups to sounds"},
    "word-builder": {"name": "Word Builder", "skill": "Spelling by sounds", "domain": "spelling",
                     "practises": "Building words letter by letter from their sounds"},
    "sentence-train": {"name": "Sentence Train", "skill": "Word order", "domain": "sentence",
                       "practises": "Placing words in the correct order"},
    "read-along": {"name": "Read Along", "skill": "Reading speed", "domain": "sentence",
                   "practises": "Reading short sentences aloud with instant feedback"},
}

DOMAIN_TO_GAME = {
    "letter": "letter-detective", "word": "sound-safari",
    "spelling": "word-builder", "sentence": "sentence-train",
}

LEVEL_UP_SCORE = 0.80
LEVEL_DOWN_SCORE = 0.50
MAX_LEVEL = 3


def weakest_domain(domain_scores):
    scored = {d: s for d, s in domain_scores.items() if s is not None}
    if not scored:
        return None
    return min(scored, key=lambda d: scored[d])


def recommend(result, limit=3):
    """result: output of scoring.score_session"""
    picks, reasons = [], {}

    def add(game, reason):
        if game not in picks:
            picks.append(game)
            reasons[game] = reason

    weakest = weakest_domain(result["domain_scores"])
    word_errors = result.get("word_errors", {})
    sentence_errors = result.get("sentence_errors", {})

    if result["reversal_rate"] >= 0.15:
        add("letter-detective", f"Reversal rate of {round(result['reversal_rate'] * 100)}%")
    if weakest == "word" and (word_errors.get("phonetic", 0) + word_errors.get("near_miss", 0)) > 0:
        add("sound-safari", "Word reading is the weakest skill, with sound errors")
    if weakest == "spelling":
        add("word-builder", "Spelling is the weakest skill")
    if sentence_errors.get("word_order", 0) + sentence_errors.get("omission", 0) > 0:
        add("sentence-train", "Word order or skipped words in sentences")
    if result.get("reading_wpm") is not None and result["reading_wpm"] < result["min_wpm"]:
        add("read-along", f"Reading speed {result['reading_wpm']} WPM is below {result['min_wpm']} WPM")

    # Fill remaining slots from the weakest domains upwards
    ordered = sorted((d for d, s in result["domain_scores"].items() if s is not None),
                     key=lambda d: result["domain_scores"][d])
    for d in ordered:
        if result["domain_scores"][d] < result["expected"]:
            add(DOMAIN_TO_GAME[d], f"{d.title()} score is below the expected level")

    if not picks:
        add("read-along", "On track. Keep reading every day")

    return [{"id": g, **GAMES[g], "reason": reasons[g]} for g in picks[:limit]]


def starting_level(age):
    age = int(age)
    return 1 if age <= 7 else 2 if age <= 9 else 3


def next_level(level, recent_scores):
    """
    Move up one band after two consecutive rounds at 80% or more,
    move down one band when the latest round is below 50%.
    recent_scores: accuracy of rounds at the current level, oldest first (0..1).
    """
    if recent_scores and recent_scores[-1] < LEVEL_DOWN_SCORE:
        return max(1, level - 1)
    if len(recent_scores) >= 2 and all(s >= LEVEL_UP_SCORE for s in recent_scores[-2:]):
        return min(MAX_LEVEL, level + 1)
    return level


def round_rewards(first_try_correct, correct, total):
    """10 XP per correct answer, 5 extra for a correct first attempt.
    Stars at 60%, 80% and 95% first try accuracy."""
    xp = 10 * correct + 5 * first_try_correct
    accuracy = first_try_correct / total if total else 0
    stars = 3 if accuracy >= 0.95 else 2 if accuracy >= 0.80 else 1 if accuracy >= 0.60 else 0
    return {"xp": xp, "stars": stars, "accuracy": round(accuracy, 4), "perfect": accuracy == 1}
