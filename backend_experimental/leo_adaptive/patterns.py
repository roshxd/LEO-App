"""
Pattern mining: turn many single mistakes into a few reliable patterns.

Counting mistakes per category is not enough. A child who misreads b once in
two tries and a child who misreads b once in forty tries both have "one b/d
error". What matters is the error RATE given how often the skill was tested,
and how sure we are about that rate given how little data we have.

For every skill key the engine has n (times tested) and k (times failed).
It uses a Beta-Binomial model:

    prior        Beta(a, b) with a = 0.5, b = 3   (expect about 14% errors)
    posterior    Beta(a + k, b + n - k)
    mean         (a + k) / (a + b + n)
    lower bound  mean - 1 standard deviation of the posterior

A skill is a pattern when the lower bound is still above 15% and it failed at
least twice. With little data the bound is wide, so one unlucky mistake is
never reported as a pattern.

Then it looks for structure inside and across patterns:
  * family level      several different blends each failed once -> "blends"
  * direction         b read as d 3 times, d read as b 0 times
  * position          most mistakes at the end of words
  * word length       many more mistakes on long words than short words
"""
import math
from collections import Counter, defaultdict

from .graphemes import family

PRIOR_A, PRIOR_B = 0.5, 3.0
MIN_ERRORS = 2
THRESHOLD = 0.15
# Generic catch-all keys are reported only as context, never as a target
GENERIC = {"consonant", "substitute:word", "letter_added"}

FAMILY_NAMES = {
    "visual": "mirror letters", "short_vowel": "short vowels", "digraph": "letter pairs like sh, ch, th",
    "vowel_team": "vowel teams like ee, ai, oa", "r_vowel": "r-controlled vowels like ar, or, ir",
    "trigraph": "three letter sounds like igh, tch", "split": "magic e words", "blend": "consonant blends",
    "final_consonant": "final sounds", "suffix": "word endings", "reversal": "reversed words",
    "transposition": "swapped letters", "guess": "guessing from the first letter",
    "omit": "skipped words", "insert": "added words", "word_order": "word order",
}


def beta_stats(k, n, a=PRIOR_A, b=PRIOR_B):
    mean = (a + k) / (a + b + n)
    var = (a + k) * (b + n - k) / ((a + b + n) ** 2 * (a + b + n + 1))
    return mean, max(0.0, mean - math.sqrt(var))


def _insight(p):
    """One plain sentence describing the pattern for a parent or teacher."""
    key, k, n = p["key"], p["errors"], p["opportunities"]
    pct = round(100 * k / n) if n else 0
    top = p["details"][0][0] if p["details"] else ""
    src, _, dst = top.partition(">")
    where = ""
    if p["positions"]:
        pos, cnt = p["positions"][0]
        if pos and cnt / max(1, k) >= 0.7 and k >= 2:
            where = {"initial": " at the start of words", "final": " at the end of words",
                     "medial": " in the middle of words"}.get(pos, "")
    fam = p["family"]
    if p["level"] == "family":
        return f"Struggles with {FAMILY_NAMES.get(fam, fam)} in general: {k} mistakes in {n} tries across {len(p['keys'])} different ones."
    if fam == "visual":
        a, b = key.split(":")[1].split("-")
        return f"Mixes up {a} and {b}: {k} of {n} times ({pct}%), most often reading {src} as {dst}{where}."
    if fam == "short_vowel":
        return f"Misreads the short vowel '{key[-1]}' {k} of {n} times ({pct}%), usually as '{dst or '?'}'."
    if fam in ("digraph", "vowel_team", "r_vowel", "trigraph"):
        g = key.split(":")[1]
        if p["modes"] and p["modes"][0][0] == "sound_alike":
            return f"Spells the '{g}' sound with other letters ({top}), {k} of {n} times. Knows the sound, not the spelling."
        return f"Reads '{g}' as '{dst or '(nothing)'}' {k} of {n} times ({pct}%). Treats the letter pair as separate letters."
    if fam == "split":
        return f"Ignores the magic e in {key.split(':')[1]} words {k} of {n} times (reads cake as cak)."
    if fam == "blend":
        return f"Drops a sound from the '{key.split(':')[1]}' blend ({top}), {k} of {n} times."
    if fam == "suffix":
        if p["modes"] and p["modes"][0][0] == "swapped":
            return f"Changes the {key.split(':')[1]} ending to another ending ({top}), {k} of {n} times."
        return f"Leaves off the -{key.split(':')[1]} ending {k} of {n} times ({pct}%)."
    if fam == "final_consonant":
        return f"Drops the last sound of words {k} of {n} times ({pct}%)."
    if fam == "reversal":
        return f"Reads short words backwards ({top}), {k} of {n} times."
    if fam == "transposition":
        return f"Swaps two letters next to each other ({top}), {k} of {n} times."
    if fam == "guess":
        return f"Guesses words from the first letter ({top}), {k} of {n} long words."
    if key == "omit:function":
        return f"Skips small words like the, to, a: {k} of {n} times ({pct}%)."
    if key == "omit:content":
        return f"Skips whole words {k} of {n} times."
    if fam == "word_order":
        return f"Changes the order of words in {k} of {n} sentences."
    if fam == "insert":
        return f"Adds words that are not there in {k} of {n} sentences."
    return f"{key}: {k} mistakes in {n} tries."


def mine(attempts):
    """
    attempts: list of analyse_attempt() results (oldest first)
    Returns {"patterns": [...], "skills": {...}, "insights": [...], "accuracy": float}
    """
    n, k = Counter(), Counter()
    context = defaultdict(list)
    length = {"short": [0, 0], "long": [0, 0]}   # [mistakes, words]
    positions = Counter()
    words_total = words_right = 0

    for a in attempts:
        for key, ok in a["observations"]:
            n[key] += 1
            k[key] += 0 if ok else 1
        for err in a["errors"]:
            context[err["feature"]].append(err)
            if err.get("position") and err["feature"] not in GENERIC:
                positions[err["position"]] += 1
        for w in a["words"]:
            if not w["expected"]:
                continue
            bucket = "long" if len(w["expected"]) >= 5 else "short"
            length[bucket][1] += 1
            words_total += 1
            if w["status"] == "correct":
                words_right += 1
            else:
                length[bucket][0] += 1

    def describe(key, keys, level):
        kk = sum(k[x] for x in keys)
        nn = sum(n[x] for x in keys)
        mean, lower = beta_stats(kk, nn)
        errs = [e for x in keys for e in context.get(x, [])]
        p = {
            "key": key, "family": family(key), "level": level, "keys": sorted(keys),
            "errors": kk, "opportunities": nn, "rate": round(kk / nn, 3) if nn else 0.0,
            "posterior": round(mean, 3), "lower": round(lower, 3),
            "members": Counter(e["feature"] for e in errs).most_common(),
            "modes": Counter(e["mode"] for e in errs).most_common(),
            "details": Counter(e["detail"] for e in errs).most_common(),
            "positions": Counter(e["position"] for e in errs if e["position"]).most_common(),
            "examples": [f"{e['word']} -> {e['observed'] or '(skipped)'}" for e in errs if e["word"]][:4],
        }
        p["insight"] = _insight(p)
        return p

    skills = {key: describe(key, [key], "specific") for key in n}
    patterns = [s for key, s in skills.items()
                if key not in GENERIC and s["errors"] >= MIN_ERRORS and s["lower"] >= THRESHOLD]

    # Family level: weak as a group even when no single member is weak yet
    by_family = defaultdict(list)
    for key in n:
        if ":" in key and key not in GENERIC:
            by_family[family(key)].append(key)
    flagged = {p["key"] for p in patterns}
    for fam, keys in by_family.items():
        failing = [x for x in keys if k[x] > 0]
        if len(failing) < 2 or all(x in flagged for x in failing):
            continue
        p = describe(fam, keys, "family")
        if p["errors"] >= MIN_ERRORS + 1 and p["lower"] >= THRESHOLD:
            patterns.append(p)

    patterns.sort(key=lambda p: (p["lower"], p["errors"]), reverse=True)

    # Patterns that cut across skills
    insights = [p["insight"] for p in patterns]
    (ls, lw), (ss, sw) = length["long"], length["short"]
    if lw >= 3 and sw >= 3:
        long_rate, short_rate = ls / lw, ss / sw
        if long_rate - short_rate >= 0.25:
            insights.append(f"Mistakes grow with word length: {round(100 * short_rate)}% on short words, "
                            f"{round(100 * long_rate)}% on words with 5 or more letters.")
    total_pos = sum(positions.values())
    if total_pos >= 4:
        pos, cnt = positions.most_common(1)[0]
        if cnt / total_pos >= 0.6:
            where = {"initial": "start", "medial": "middle", "final": "end"}[pos]
            insights.append(f"{round(100 * cnt / total_pos)}% of letter mistakes happen at the {where} of words.")

    return {
        "patterns": patterns,
        "skills": skills,
        "insights": insights,
        "accuracy": round(words_right / words_total, 3) if words_total else None,
        "attempts": len(attempts),
    }
