"""
Content generation: new practice sentences and minimal pairs.

1. Targeted sentence generation (weighted template filling)
   Sentences are built from simple grammar templates such as
       The {adj} {subject} {move-verb} {prep} the {place}.
   Each slot is filled by weighted random sampling. A word's weight is
       1 + 6 x (number of times it tests a target skill)
   so a child weak on b/d gets "The bad dog dug in the bed" far more often
   than "The sad cat ran to the shop", while the grammar stays correct.

2. Minimal pair search
   A minimal pair is two real words that differ only in the sound the child
   confuses: bad/dad, ship/sip, stop/top, cap/cape. They are found by
   replacing the confused letters in every lexicon word and keeping the
   result only if it is also a real word. The contrast comes from the
   child's own mistakes (if they read sh as s, the pairs are sh vs s).
"""
import random
from functools import lru_cache

from .graphemes import matches, segment, stems, suffix_of, word_opportunities
from .lexicon import (ADJECTIVES, LEXICON, OBJECTS, PEOPLE, PEOPLE_ADJECTIVES, PLACES, SUBJECTS,
                      THING_ADJECTIVES,
                      VERBS_MOVE, VERBS_TAKE, tokenize)

STAY_VERBS = {"hid", "sat", "slept", "stood", "rested", "napped", "played"}

TEMPLATES = [
    "the {adj} {subj} {move} {prep} the {place}.",
    "the {subj} {take} the {adj2} {obj}.",
    "{a} {subj} {take} {a} {obj} {prep2} the {place}.",
    "the {subj} and the {subj2} {move} {prep} the {place}.",
    "the {subj} {move} {prep} the {adj2} {place}.",
    "is the {obj} {prep2} the {place}?",
    "the {subj} {take} {a} {obj} and {move} {prep} the {place}.",
    "{a} {adj} {subj} had {a} {adj2} {obj}.",
    "the {subj} {take} two {adj2} {objs}.",
    "the {subj} {move} {prep} the {place} with three {objs}.",
]


def plural(word):
    return word + ("es" if word.endswith(("s", "sh", "ch", "x")) else "s")


@lru_cache(maxsize=20000)
def _weight(word, targets):
    opps = word_opportunities(word)
    hits = sum(c for key, c in opps.items() for t in targets if matches(key, t))
    return 1 + 6 * hits


def _pick(rng, words, targets, avoid=()):
    pool = [w for w in words if w not in avoid] or list(words)
    return rng.choices(pool, weights=[_weight(w, targets) for w in pool], k=1)[0]


def _article(next_word):
    return "an" if next_word[0] in "aeiou" else "a"


def generate_sentences(targets, count, rng=None):
    """Build `count` sentences biased towards the target skill keys."""
    rng = rng or random.Random()
    targets = tuple(targets)
    out = set()
    tries = 0
    while len(out) < count and tries < count * 6:
        tries += 1
        t = rng.choice(TEMPLATES)
        place = _pick(rng, list(PLACES), targets)
        subj = _pick(rng, SUBJECTS, targets)
        slots = {
            "adj": _pick(rng, PEOPLE_ADJECTIVES if subj in PEOPLE else ADJECTIVES, targets),
            "subj": subj,
            "move": _pick(rng, VERBS_MOVE, targets),
            "take": _pick(rng, VERBS_TAKE, targets),
            "obj": _pick(rng, OBJECTS, targets),
            "objs": _pick(rng, [plural(o) for o in OBJECTS], targets),
            "place": place,
            "prep": None,
            "prep2": rng.choice([p for p in PLACES[place] if p in ("in", "on")] or ["in"]),
        }
        # Verbs of staying put go with in/on, verbs of moving can also take to/up
        if slots["move"] in STAY_VERBS:
            slots["prep"] = rng.choice([p for p in PLACES[place] if p in ("in", "on")] or ["in"])
        else:
            slots["prep"] = rng.choice(PLACES[place])
        slots["subj2"] = _pick(rng, SUBJECTS, targets, avoid={slots["subj"]})
        slots["adj2"] = _pick(rng, THING_ADJECTIVES, targets, avoid={slots["adj"]})
        words = []
        for part in t.split(" "):
            if part == "{a}":
                words.append("{a}")
                continue
            words.append(part.format(**slots) if "{" in part else part)
        # fill articles now that the next word is known
        for i, w in enumerate(words):
            if w == "{a}":
                words[i] = _article(words[i + 1])
        s = " ".join(words)
        out.add(s[0].upper() + s[1:])
    return sorted(out)


# ---------------------------------------------------------------- minimal pairs

def contrast_pairs(src, dst, limit=8, rng=None):
    """Real word pairs where `src` letters are replaced by `dst` letters."""
    rng = rng or random.Random()
    pairs = set()
    for w in LEXICON:
        start = w.find(src)
        while start != -1:
            other = w[:start] + dst + w[start + len(src):]
            if other != w and other in LEXICON and len(other) >= 2:
                pairs.add((w, other))
            start = w.find(src, start + 1)
    pairs = sorted(pairs)
    rng.shuffle(pairs)
    return pairs[:limit]


def split_e_pairs(vowel_tag, limit=8, rng=None):
    """cap/cape, kit/kite: same word with and without the magic e."""
    rng = rng or random.Random()
    v = vowel_tag[0]
    out = [(w[:-1], w) for w in LEXICON
           if len(w) >= 3 and w[:-1] in LEXICON and any(g.tag == vowel_tag for g in segment(w))]
    out = [p for p in out if v in p[0]]
    out.sort()
    rng.shuffle(out)
    return out[:limit]


def suffix_pairs(suffix, limit=8, rng=None):
    rng = rng or random.Random()
    out = []
    for w in LEXICON:
        if suffix_of(w) == suffix:
            base = sorted(s for s in stems(w, suffix) if s in LEXICON)
            if base:
                out.append((base[0], w))
    out.sort()
    rng.shuffle(out)
    return out[:limit]


def reversal_pairs(limit=8, rng=None):
    rng = rng or random.Random()
    out = sorted({tuple(sorted((w, w[::-1]))) for w in LEXICON if len(w) >= 2 and w[::-1] in LEXICON and w[::-1] != w})
    rng.shuffle(out)
    return out[:limit]


def transposition_pairs(limit=8, rng=None):
    rng = rng or random.Random()
    out = set()
    for w in LEXICON:
        for i in range(len(w) - 1):
            o = w[:i] + w[i + 1] + w[i] + w[i + 2:]
            if o != w and o in LEXICON:
                out.add(tuple(sorted((w, o))))
    out = sorted(out)
    rng.shuffle(out)
    return out[:limit]


def final_sound_pairs(limit=8, rng=None):
    rng = rng or random.Random()
    out = sorted((w[:-1], w) for w in LEXICON
                 if len(w) >= 3 and w[:-1] in LEXICON and w[-1] not in "aeiouys" and not w.endswith("ng"))
    rng.shuffle(out)
    return out[:limit]


def words_with(target, limit=10, rng=None, exclude=()):
    """Lexicon words that test a target skill, short words first."""
    rng = rng or random.Random()
    found = [w for w in LEXICON if w not in exclude and any(matches(k, target) for k in word_opportunities(w))]
    rng.shuffle(found)
    found.sort(key=len)
    return found[:limit]


def content_words(sentence):
    from .lexicon import FUNCTION_WORDS
    return {w for w in tokenize(sentence) if w not in FUNCTION_WORDS}
