"""
Mistake extraction: compare what the child should have read with what they said.

Two passes:
  1. Word level. Align the two word lists (weighted Damerau-Levenshtein over
     words). This finds skipped words, extra words, swapped word order and
     misread words.
  2. Grapheme level. For every misread word, align its letters, map each
     letter edit back to the grapheme it belongs to, and describe exactly
     what happened to that grapheme: "b read as d at the start of the word",
     "sh reduced to s", "magic e ignored", "-ed ending dropped".

Every mistake becomes a feature key (visual:b-d, digraph:sh, blend:st,
split:a_e, suffix:ed, omit:function ...) plus a mode (mirror, reduced,
dropped, sound_alike ...) and a detail (b>d, sh>s, st>t). The keys are the
same keys that graphemes.word_opportunities() produces, so every error can
be compared with how many times that skill was tested.
"""
from collections import Counter

from .align import DEL, EQ, INS, SUB, TRANS, align, similarity
from .graphemes import (VISUAL_BY_LETTER, VOICING_PAIRS, VOWELS, segment, stems, suffix_of,
                        word_opportunities)
from .lexicon import FILLERS, FUNCTION_WORDS, LEXICON, tokenize

# Letters that sound the same in different spellings (used to spot "spelling by sound")
SOUNDS = {
    "ph": "f", "f": "f", "ff": "f", "ck": "k", "k": "k", "c": "k", "ch": "ch", "tch": "ch",
    "ee": "E", "ea": "E", "e_e": "E", "ai": "A", "ay": "A", "a_e": "A", "oa": "O", "o_e": "O",
    "igh": "I", "i_e": "I", "ie": "I", "y": "I", "oo": "U", "ew": "U", "ue": "U", "u_e": "U",
    "s": "s", "ss": "s", "z": "z", "j": "j", "dge": "j", "ge": "j", "wr": "r", "r": "r",
    "kn": "n", "n": "n", "qu": "kw", "kw": "kw", "x": "ks", "ks": "ks", "er": "R", "ir": "R",
    "ur": "R", "aw": "AW", "au": "AW", "oi": "OI", "oy": "OI", "wh": "w", "w": "w", "sh": "sh",
}

_MIRROR = {frozenset(p.split("-")) for pairs in VISUAL_BY_LETTER.values() for p in pairs}
WHOLE_WORD = {"omit", "guess", "substitute", "reversal"}  # these replace grapheme checks


def letter_cost(x, y):
    if frozenset((x, y)) in _MIRROR:
        return 0.5
    if x in VOWELS and y in VOWELS:
        return 0.6
    if frozenset((x, y)) in VOICING_PAIRS:
        return 0.7
    return 1.0


def word_cost(x, y):
    return 1.0 - similarity(x, y)


def _err(feature, mode, detail="", position=None):
    return {"feature": feature, "mode": mode, "detail": detail, "position": position}


# ---------------------------------------------------------------- one misread word

def analyse_word(expected, observed):
    """List of mistakes for one expected word that was read as another word."""
    e, o = expected.lower(), observed.lower()
    if e == o:
        return []
    if len(e) > 1 and o == e[::-1]:
        return [_err("reversal:word", "whole_word", f"{e}>{o}")]

    suf = suffix_of(e)
    if suf:
        base = stems(e, suf)
        if o in base:
            return [_err(f"suffix:{suf}", "dropped", f"-{suf}>", "final")]
        other = suffix_of(o)
        if other and other != suf and base & stems(o, other):
            return [_err(f"suffix:{suf}", "swapped", f"-{suf}>-{other}", "final")]

    if similarity(e, o) < 0.34:
        if len(e) >= 3 and o[:1] == e[:1]:
            return [_err("guess:first_letter", "guess", f"{e}>{o}", "initial")]
        return [_err("substitute:word", "real_word" if o in LEXICON else "other", f"{e}>{o}")]

    graphemes = segment(e)
    owner = {}
    for g in graphemes:
        for k in range(len(g.text)):
            owner[g.start + k] = g.index
    seen = {g.index: [] for g in graphemes}       # observed letters per grapheme
    changed, deleted = set(), {g.index: [] for g in graphemes}
    swapped = set()
    errors = []

    _, ops = align(e, o, letter_cost, 1.0, 1.0, trans_cost=0.7)
    last = 0
    for op, i, j in ops:
        if op == EQ:
            last = owner[i]; seen[last].append(o[j])
        elif op == SUB:
            last = owner[i]; seen[last].append(o[j]); changed.add(last)
        elif op == DEL:
            last = owner[i]; deleted[last].append(e[i]); changed.add(last)
        elif op == INS:
            seen[last].append(o[j]); changed.add(last)
        elif op == TRANS:
            g1, g2 = owner[i], owner[i + 1]
            seen[g1].append(o[j]); seen[g2].append(o[j + 1])
            swapped.update((g1, g2)); last = g2
            errors.append(_err("transposition", "swap", f"{e[i:i + 2]}>{o[j:j + 2]}"))

    split_done = False
    for g in graphemes:
        if g.index not in changed or g.index in swapped:
            continue
        got = "".join(seen[g.index])
        if got == g.text:
            continue
        if g.kind == "silent_e":
            if not split_done:
                errors.append(_err(f"split:{g.tag}", "dropped_e", f"{g.tag}>", g.position))
                split_done = True
            continue
        if got == "":
            if g.blend:
                reduced = g.blend.replace(g.text, "", 1)
                where = "initial" if e.startswith(g.blend) else "final"
                errors.append(_err(f"blend:{g.blend}", "reduced", f"{g.blend}>{reduced}", where))
            elif g.kind == "consonant" and g.position == "final":
                errors.append(_err("final_consonant", "dropped", f"{g.text}>", "final"))
            else:
                errors.append(_err(g.key, "dropped", f"{g.text}>", g.position))
            continue
        sound = SOUNDS.get(g.tag or g.text)
        if sound and sound == SOUNDS.get(got):
            errors.append(_err(g.key, "sound_alike", f"{g.tag or g.text}>{got}", g.position))
            if g.tag:
                split_done = True
            continue
        if len(g.text) == 1 and len(got) == 1:
            pair = frozenset((g.text, got))
            if pair in _MIRROR:
                name = "-".join(sorted(pair, key=lambda c: "bdpqmwnu".index(c)))
                errors.append(_err(f"visual:{name}", "mirror", f"{g.text}>{got}", g.position))
            elif g.text in VOWELS and got in VOWELS:
                errors.append(_err(g.key, "vowel_swap", f"{g.text}>{got}", g.position))
            elif g.blend:
                where = "initial" if e.startswith(g.blend) else "final"
                errors.append(_err(f"blend:{g.blend}", "swap", f"{g.text}>{got}", where))
            else:
                mode = "voicing" if pair in VOICING_PAIRS else "swap"
                errors.append(_err("consonant", mode, f"{g.text}>{got}", g.position))
            continue
        if len(g.text) == 1 and (got.startswith(g.text) or got.endswith(g.text)):
            errors.append(_err("letter_added", "added", f"{g.text}>{got}", g.position))
            continue
        if len(g.text) > 1 and len(got) < len(g.text) and all(ch in g.text for ch in got):
            errors.append(_err(g.key, "reduced", f"{g.text}>{got}", g.position))
            continue
        errors.append(_err(g.key, "swap", f"{g.tag or g.text}>{got}", g.position))

    if not errors:
        errors.append(_err("substitute:word", "other", f"{e}>{o}"))
    return errors


# ---------------------------------------------------------------- whole attempt

def analyse_attempt(expected, response):
    """
    Compare a sentence with what the child read.

    Returns:
        words         one row per aligned word with its mistakes
        errors        flat list of mistakes (feature, mode, detail, position, word)
        observations  [skill key, 1 if passed else 0] for every skill tested
        accuracy      share of expected words read correctly
    """
    exp = tokenize(expected)
    obs = [w for w in tokenize(response) if w not in FILLERS]
    rows, sentence_errors = [], []

    if exp and exp != obs and sorted(exp) == sorted(obs):
        # All the right words in the wrong order
        rows = [{"expected": a, "observed": b, "status": "correct" if a == b else "moved", "errors": []}
                for a, b in zip(exp, obs)]
        sentence_errors.append(_err("word_order", "reordered", " ".join(obs)))
    else:
        _, ops = align(exp, obs, word_cost, 1.0, 1.0, trans_cost=0.6)
        for op, i, j in ops:
            if op == EQ:
                rows.append({"expected": exp[i], "observed": obs[j], "status": "correct", "errors": []})
            elif op == TRANS:
                rows.append({"expected": exp[i], "observed": obs[j], "status": "moved", "errors": []})
                rows.append({"expected": exp[i + 1], "observed": obs[j + 1], "status": "moved", "errors": []})
                sentence_errors.append(_err("word_order", "swapped", f"{exp[i]} {exp[i + 1]}>{obs[j]} {obs[j + 1]}"))
            elif op == DEL:
                rows.append({"expected": exp[i], "observed": None, "status": "omitted", "errors": []})
            elif op == INS:
                rows.append({"expected": None, "observed": obs[j], "status": "inserted", "errors": []})
            else:
                rows.append({"expected": exp[i], "observed": obs[j], "status": "error",
                             "errors": analyse_word(exp[i], obs[j])})

        # A word that was skipped in one place and said in another was moved, not lost
        dropped = [r for r in rows if r["status"] == "omitted"]
        added = [r for r in rows if r["status"] == "inserted"]
        for d in dropped:
            match = next((a for a in added if a["observed"] == d["expected"]), None)
            if match:
                d["status"], d["observed"] = "moved", d["expected"]
                rows.remove(match); added.remove(match)
                if not any(err["feature"] == "word_order" for err in sentence_errors):
                    sentence_errors.append(_err("word_order", "moved", d["expected"]))
        for r in rows:
            if r["status"] == "omitted":
                kind = "omit:function" if r["expected"] in FUNCTION_WORDS else "omit:content"
                r["errors"] = [_err(kind, "skipped", f"{r['expected']}>")]
        if any(r["status"] == "inserted" for r in rows):
            extra = [r["observed"] for r in rows if r["status"] == "inserted"]
            sentence_errors.append(_err("insert:word", "added", "+" + " ".join(extra)))

    # Observations: every skill tested in every expected word, passed or failed
    observations = []
    for r in rows:
        if not r["expected"]:
            continue
        opps = word_opportunities(r["expected"])
        failed = Counter(err["feature"] for err in r["errors"])
        whole = any(err["feature"].split(":")[0] in WHOLE_WORD for err in r["errors"])
        for key, n in opps.items():
            word_level = key.split(":")[0] in WHOLE_WORD or key in ("transposition", "letter_added")
            if whole and not word_level:
                continue  # letters were not really attempted, do not score them
            k = min(failed.pop(key, 0), n)
            observations += [[key, 0]] * k + [[key, 1]] * (n - k)
        for key, k in failed.items():  # a mistake on a skill the word did not list
            observations += [[key, 0]] * k
    if len(exp) >= 3:
        observations.append(["word_order", 0 if any(e["feature"] == "word_order" for e in sentence_errors) else 1])
    observations.append(["insert:word", 0 if any(e["feature"] == "insert:word" for e in sentence_errors) else 1])

    flat = []
    for n, r in enumerate(rows):
        for err in r["errors"]:
            flat.append({**err, "word": r["expected"], "observed": r["observed"], "word_index": n})
    for err in sentence_errors:
        flat.append({**err, "word": None, "observed": None, "word_index": None})

    correct = sum(1 for r in rows if r["expected"] and r["status"] == "correct")
    return {
        "expected": expected,
        "response": response,
        "words": rows,
        "errors": flat,
        "observations": observations,
        "accuracy": round(correct / len(exp), 3) if exp else 0.0,
    }
