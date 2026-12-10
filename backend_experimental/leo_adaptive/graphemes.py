"""
Grapheme segmentation and "opportunity" features.

A grapheme is the group of letters that makes one sound: "sh" in ship, "ee"
in sheep, "igh" in night, the split "a_e" in cake. Children make mistakes on
graphemes, not on random letters, so the engine reasons at this level.

word_opportunities(word) lists every skill a word tests. For example "stick"
tests the blend st, the short vowel i, the digraph ck, and the mirror letter
pairs for none of its letters. A skill only counts as weak when the child
fails it often compared to how often it was tested (see patterns.py).
"""
from collections import Counter
from dataclasses import dataclass

from .lexicon import FUNCTION_WORDS, LEXICON

VOWELS = set("aeiou")
TRIGRAPHS = ("igh", "tch", "dge")
DIGRAPHS = ("sh", "ch", "th", "wh", "ph", "ck", "ng", "qu", "wr", "kn")
R_VOWELS = ("ar", "or", "er", "ir", "ur")
VOWEL_TEAMS = ("ee", "ea", "oa", "ai", "ay", "oo", "ou", "ow", "oi", "oy", "aw", "ew", "ie", "ue")

# Letters that are mirror images or rotations of each other
VISUAL_PAIRS = ("b-d", "p-q", "b-p", "d-q", "m-w", "n-u")
VISUAL_BY_LETTER = {}
for _pair in VISUAL_PAIRS:
    _x, _y = _pair.split("-")
    VISUAL_BY_LETTER.setdefault(_x, []).append(_pair)
    VISUAL_BY_LETTER.setdefault(_y, []).append(_pair)

# Voiced / unvoiced consonants that sound almost the same
VOICING_PAIRS = {frozenset(p) for p in ("bp", "dt", "gk", "vf", "zs", "jc")}

SPLIT_EXCEPTIONS = {"come", "some", "have", "give", "live", "love", "done", "gone", "one",
                    "none", "were", "there", "where", "move", "dove", "glove", "the", "were"}

SUFFIXES = ("ing", "ed", "es", "s")
NOT_SUFFIX = {
    "bed", "red", "fed", "led", "wed", "shed", "sled", "fled", "sped", "bled", "need", "seed",
    "feed", "weed", "reed", "speed", "bleed", "greed", "breed", "bus", "gas", "yes", "this",
    "his", "is", "was", "has", "us", "plus", "its", "bring", "king", "ring", "sing", "wing",
    "thing", "spring", "sting", "swing", "string", "morning", "ceiling", "nothing", "something",
    "always", "does", "goes", "news", "lens", "series", "dress", "glass", "grass", "class",
    "chess", "kiss", "miss", "boss", "less", "mess", "moss", "hers", "yours", "ours", "bless",
}


@dataclass
class Grapheme:
    text: str          # letters, e.g. "sh"
    kind: str          # consonant, vowel, digraph, trigraph, vowel_team, r_vowel, silent_e
    start: int         # index of the first letter in the word
    index: int = 0     # index of the grapheme in the word
    position: str = "medial"   # initial, medial, final
    blend: str = None  # e.g. "st" when this letter is part of a consonant blend
    tag: str = None    # e.g. "a_e" for the vowel and the silent e of a split digraph

    @property
    def key(self):
        """The main skill this grapheme tests."""
        if self.tag:
            return f"split:{self.tag}"
        if self.kind == "vowel":
            return f"short_vowel:{self.text}"
        if self.kind == "consonant":
            return "consonant"
        return f"{self.kind}:{self.text}"


def segment(word):
    """Split a word into graphemes using longest match first."""
    w = word.lower()
    out, i = [], 0
    while i < len(w):
        tri, di = w[i:i + 3], w[i:i + 2]
        if tri in TRIGRAPHS:
            g = Grapheme(tri, "trigraph", i)
        elif di in DIGRAPHS:
            g = Grapheme(di, "digraph", i)
        elif di in R_VOWELS:
            g = Grapheme(di, "r_vowel", i)
        elif di in VOWEL_TEAMS:
            g = Grapheme(di, "vowel_team", i)
        elif w[i] in VOWELS:
            g = Grapheme(w[i], "vowel", i)
        else:
            g = Grapheme(w[i], "consonant", i)
        out.append(g)
        i += len(g.text)

    # Split digraph (magic e): single vowel + single consonant + final e, as in cake, kite, hope
    if (len(out) >= 3 and w not in SPLIT_EXCEPTIONS and out[-1].text == "e" and out[-1].kind == "vowel"
            and out[-2].kind == "consonant" and out[-2].text not in "wxy" and out[-3].kind == "vowel"):
        tag = f"{out[-3].text}_e"
        out[-3].tag = tag
        out[-1].kind, out[-1].tag, out[-1].position = "silent_e", tag, "final"

    sounding = [g for g in out if g.kind != "silent_e"]
    for n, g in enumerate(out):
        g.index = n
    if sounding:
        sounding[0].position = "initial"
        if len(sounding) > 1:
            sounding[-1].position = "final"

    # Consonant blends: two or more single consonants together at the start or end
    def mark(run):
        if len(run) >= 2:
            text = "".join(g.text for g in run)
            for g in run:
                g.blend = text

    lead = []
    for g in sounding:
        if g.kind != "consonant":
            break
        lead.append(g)
    mark(lead)
    tail = []
    for g in reversed(sounding):
        if g.kind != "consonant":
            break
        tail.insert(0, g)
    if len(tail) < len(sounding):  # not the same run as the lead
        mark(tail)
    return out


def blends(graphemes):
    seen = []
    for g in graphemes:
        if g.blend and g.blend not in seen:
            seen.append(g.blend)
    return seen


def suffix_of(word):
    w = word.lower()
    if w in NOT_SUFFIX:
        return None
    if w.endswith("ing") and len(w) >= 5:
        return "ing"
    if w.endswith("ed") and len(w) >= 4:
        return "ed"
    if w.endswith("es") and len(w) >= 5 and w[-3] in "sxzh":
        return "es"
    if w.endswith("s") and len(w) >= 4 and not w.endswith("ss") and w[-2] not in "us":
        return "s"
    return None


def stems(word, suffix):
    """Possible stems: hopped -> hop, baked -> bake, making -> make."""
    base = word[: -len(suffix)]
    out = {base}
    if suffix in ("ed", "ing") and len(base) >= 3 and base[-1] == base[-2] and base[-1] not in "lsz":
        out.add(base[:-1])
    if suffix == "ed":
        out.add(word[:-1])
    if suffix == "ing":
        out.add(base + "e")
    if suffix == "es":
        out.add(word[:-1])
    return out


def word_opportunities(word):
    """Counter of every skill this word tests (one count per occurrence)."""
    w = word.lower()
    c = Counter()
    if not w:
        return c
    gs = segment(w)
    for g in gs:
        if g.kind in ("consonant", "vowel") and len(g.text) == 1:
            for pair in VISUAL_BY_LETTER.get(g.text, ()):
                c[f"visual:{pair}"] += 1
        if g.kind == "silent_e":
            continue
        if g.kind == "consonant":
            c["consonant"] += 1
            if not g.blend and g.position == "final" and len(gs) > 1:
                c["final_consonant"] += 1
        else:
            c[g.key] += 1
    for b in blends(gs):
        c[f"blend:{b}"] += 1

    c["substitute:word"] += 1
    if len(w) >= 3:
        c["transposition"] += 1
        c["guess:first_letter"] += 1
    if len(w) >= 2:
        c["letter_added"] += 1
    suf = suffix_of(w)
    if suf:
        c[f"suffix:{suf}"] += 1
    rev = w[::-1]
    if rev != w and rev in LEXICON:
        c["reversal:word"] += 1
    c["omit:function" if w in FUNCTION_WORDS else "omit:content"] += 1
    return c


def family(key):
    return key.split(":", 1)[0]


def matches(opp_key, target_key):
    """True when a skill key belongs to a target. A target can be a full key
    (visual:b-d) or a whole family (blend)."""
    return opp_key == target_key or (":" not in target_key and family(opp_key) == target_key)
