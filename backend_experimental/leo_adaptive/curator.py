"""
Choosing what the child reads next.

Diagnostic (first assessment): greedy weighted set cover
    Every sentence tests a set of skills. Pick the sentence that tests the most
    skills not tested yet, repeat. A handful of sentences then covers mirror
    letters, digraphs, blends, vowel teams, magic e, endings and so on.

Practice (after mistakes are known): score, then Maximal Marginal Relevance
    1. Candidates = the sentence bank + a few hundred sentences generated for
       the child's weak skills (generator.py).
    2. Score each candidate:
           relevance = sum over targets of  weight(target) x min(hits, 4) / 4
                       + 0.15 for every target it practises at least once
           penalty   = 0.08 x |words - target length|
       weight(target) is the posterior error rate from patterns.py, so the
       weakest skill gets the most practice. Target length depends on the
       child's accuracy (short sentences when struggling).
    3. Pick sentences with MMR (Carbonell and Goldstein, 1998):
           next = argmax  0.7 x score(s) - 0.3 x max similarity(s, already picked)
       similarity is Jaccard overlap of content words. This stops the list
       from being five near-copies of the same sentence.

Drills: each pattern gets an exercise that matches how the child failed,
built from their own error details (minimal pairs for b>d, magic e pairs
for a dropped e, unscramble for word order, fill the gap for skipped words).
"""
import random
from collections import Counter

from .align import jaccard
from .generator import (content_words, contrast_pairs, final_sound_pairs, generate_sentences,
                        reversal_pairs, split_e_pairs, suffix_pairs, transposition_pairs, words_with)
from .graphemes import family, matches, word_opportunities
from .lexicon import FUNCTION_WORDS, LEXICON, SENTENCE_BANK, tokenize

BROAD = {"consonant", "substitute:word", "letter_added", "transposition", "guess:first_letter",
         "insert:word", "omit:content", "omit:function", "word_order"}


def sentence_opportunities(sentence):
    words = tokenize(sentence)
    c = Counter()
    for w in words:
        c.update(word_opportunities(w))
    if len(words) >= 3:
        c["word_order"] += 1
    c["insert:word"] += 1
    return c


# ---------------------------------------------------------------- diagnostic

def diagnostic(n=8, rng=None, exclude=(), per_family=3):
    """Greedy multi-cover: keep picking the sentence that adds the most still
    needed tests, until every skill family has been tested `per_family` times."""
    rng = rng or random.Random()
    pool = [s for s in SENTENCE_BANK if s not in exclude]
    opps = {s: Counter({k: c for k, c in sentence_opportunities(s).items() if k not in BROAD}) for s in pool}
    fams = {s: Counter() for s in pool}
    for s in pool:
        for k, c in opps[s].items():
            fams[s][family(k)] += c
    need = Counter({f: per_family for s in pool for f in fams[s]})
    covered, chosen = set(), []
    while pool and len(chosen) < n:
        def gain(s):
            fam_gain = sum(min(need[f], c) for f, c in fams[s].items())
            return fam_gain + 0.3 * len(set(opps[s]) - covered) + rng.random() * 0.5
        best = max(pool, key=gain)
        chosen.append(best)
        covered |= set(opps[best])
        for f, c in fams[best].items():
            need[f] = max(0, need[f] - c)
        pool.remove(best)
    return chosen


# ---------------------------------------------------------------- practice

def _target_length(accuracy):
    if accuracy is None or accuracy < 0.6:
        return 5
    return 7 if accuracy < 0.85 else 9


def practice_sentences(patterns, accuracy, k=5, seen=(), rng=None):
    rng = rng or random.Random()
    targets = patterns[:3]
    keys = [t["key"] for t in targets]
    weight = {t["key"]: max(0.2, t["posterior"]) for t in targets}
    goal = _target_length(accuracy)

    pool = set(SENTENCE_BANK) | set(generate_sentences(keys, 300, rng))
    pool -= set(seen)
    scored = []
    for s in pool:
        opps = sentence_opportunities(s)
        hits = {t: sum(c for key, c in opps.items() if matches(key, t)) for t in keys}
        relevance = sum(weight[t] * min(h, 4) / 4 + (0.15 if h else 0) for t, h in hits.items())
        if keys and relevance == 0:
            continue
        score = relevance - 0.08 * abs(len(tokenize(s)) - goal)
        scored.append((score, s, hits))

    picked = []
    lam = 0.7
    while scored and len(picked) < k:
        def mmr(item):
            sim = max((jaccard(content_words(item[1]), content_words(p[1])) for p in picked), default=0.0)
            return lam * item[0] - (1 - lam) * sim
        best = max(scored, key=mmr)
        picked.append(best)
        scored.remove(best)

    out = []
    for score, s, hits in picked:
        focus = [w for w in tokenize(s) if any(matches(key, t) for key in word_opportunities(w) for t in keys)]
        reason = ", ".join(f"{h} x {t}" for t, h in hits.items() if h)
        out.append({
            "text": s,
            "source": "bank" if s in SENTENCE_BANK else "generated",
            "score": round(score, 3),
            "practises": {t: h for t, h in hits.items() if h},
            "focus_words": sorted(set(w for w in focus if w not in FUNCTION_WORDS or "omit:function" in keys)),
            "why": f"Practises {reason}" if reason else "General reading practice",
        })
    return out


def _quiz(pairs, rng):
    """Listen and pick: the grown up says one word, the child taps it."""
    items = []
    for a, b in pairs:
        say = rng.choice((a, b))
        options = [a, b]
        rng.shuffle(options)
        items.append({"say": say, "options": options})
    return items


def drill_for(pattern, sentences, rng=None):
    """One exercise built from how this child actually failed."""
    rng = rng or random.Random()
    key, fam = pattern["key"], pattern["family"]
    if ":" not in key and pattern.get("members"):
        key = pattern["members"][0][0]  # family pattern: drill its most failed member
    top = pattern["details"][0][0] if pattern["details"] else ""
    src, _, dst = top.partition(">")
    texts = [s["text"] for s in sentences] or SENTENCE_BANK[:3]

    def pairs_drill(pairs, title, instruction):
        return {"pattern": key, "type": "minimal_pairs", "title": title, "instruction": instruction,
                "pairs": [list(p) for p in pairs], "quiz": _quiz(pairs, rng)}

    if fam == "visual":
        a, b = key.split(":")[1].split("-")
        pairs = contrast_pairs(a, b, rng=rng) or contrast_pairs(b, a, rng=rng)
        return pairs_drill(pairs, f"{a} or {b}?", f"Read each pair slowly. Trace the first letter with a finger. Then pick the word the grown up says.")
    if fam in ("short_vowel", "digraph", "vowel_team", "r_vowel", "trigraph", "consonant") and src and dst:
        pairs = contrast_pairs(src, dst, rng=rng)
        if pairs:
            return pairs_drill(pairs, f"{src} or {dst}?", f"These words change only {src} to {dst}. Read both and hear the difference.")
    if fam in ("digraph", "vowel_team", "r_vowel", "trigraph", "short_vowel"):
        g = key.split(":")[1]
        return {"pattern": key, "type": "focus_words", "title": f"The '{g}' sound",
                "instruction": f"Find '{g}' in each word, say its sound, then read the whole word.",
                "words": words_with(key, rng=rng)}
    if fam == "split":
        tag = key.split(":")[1] if ":" in key else "a_e"
        return pairs_drill(split_e_pairs(tag, rng=rng) or split_e_pairs("a_e", rng=rng), "Magic e",
                           "The e at the end is silent but changes the vowel. Read cap, then cape.")
    if fam == "blend":
        blend = key.split(":")[1] if ":" in key else "st"
        reduced = dst if (dst and src == blend) else blend[1:]
        pairs = contrast_pairs(blend, reduced, rng=rng) or contrast_pairs("st", "t", rng=rng)
        return pairs_drill(pairs, f"Hear every sound in {blend}",
                           "Say each sound slowly, then push them together. Do not skip one.")
    if fam == "suffix":
        suf = key.split(":")[1] if ":" in key else "ed"
        return pairs_drill(suffix_pairs(suf, rng=rng) or suffix_pairs("ed", rng=rng), f"Look at the ending -{suf}",
                           "Cover the ending with a finger, read the word, then uncover it and read again.")
    if fam == "final_consonant":
        return pairs_drill(final_sound_pairs(rng=rng), "The last sound",
                           "Point to the last letter before reading. Both words are real, only the end changes.")
    if fam == "reversal":
        return pairs_drill(reversal_pairs(rng=rng), "Left to right",
                           "Put a finger under the first letter and slide right while reading.")
    if fam == "transposition":
        return pairs_drill(transposition_pairs(rng=rng), "Letter order",
                           "These words use the same letters in a different order.")
    if fam == "guess":
        items = []
        for w in [w for s in texts for w in tokenize(s) if len(w) >= 4][:6]:
            same = [x for x in LEXICON if x[0] == w[0] and x != w and abs(len(x) - len(w)) <= 1]
            options = rng.sample(same, min(2, len(same))) + [w]
            rng.shuffle(options)
            items.append({"say": w, "options": options})
        return {"pattern": key, "type": "whole_word", "title": "Look at the whole word",
                "instruction": "All the choices start with the same letter. Check the middle and the end.",
                "quiz": items}
    if key == "word_order" or fam == "word_order":
        items = []
        for s in texts[:4]:
            words = tokenize(s)
            mixed = words[:]
            while len(words) > 1 and mixed == words:
                rng.shuffle(mixed)
            items.append({"answer": " ".join(words), "tiles": mixed})
        return {"pattern": key, "type": "unscramble", "title": "Build the sentence",
                "instruction": "Put the word tiles in order, then read the sentence.", "items": items}
    if fam == "omit" or fam == "insert":
        items = []
        for s in texts[:4]:
            words = tokenize(s)
            gaps = [i for i, w in enumerate(words) if w in FUNCTION_WORDS] or [0]
            i = rng.choice(gaps)
            options = rng.sample(sorted({"the", "a", "to", "in", "on", "and"} - {words[i]}), 2) + [words[i]]
            rng.shuffle(options)
            items.append({"text": " ".join(w if n != i else "____" for n, w in enumerate(words)),
                          "answer": words[i], "options": options})
        return {"pattern": key, "type": "fill_gap", "title": "Every word counts",
                "instruction": "Point to each word while reading. Fill the gap with the missing small word.",
                "items": items}
    return {"pattern": key, "type": "read_again", "title": "Read again",
            "instruction": "Read the practice sentences slowly, pointing to each word.", "items": texts}


def practice_plan(profile, k=5, seen=(), rng=None):
    rng = rng or random.Random()
    patterns = profile["patterns"]
    sentences = practice_sentences(patterns, profile.get("accuracy"), k=k, seen=seen, rng=rng)
    drills, titles = [], set()
    for p in patterns[:4]:
        d = drill_for(p, sentences, rng)
        if d["title"] not in titles:  # a group pattern and its member can produce the same drill
            titles.add(d["title"])
            drills.append(d)
    drills = drills[:3]
    return {
        "targets": [{"key": p["key"], "level": p["level"], "posterior": p["posterior"], "insight": p["insight"]}
                    for p in patterns[:3]],
        "sentences": sentences,
        "drills": drills,
    }
