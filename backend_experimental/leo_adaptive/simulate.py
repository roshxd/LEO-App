"""
Synthetic children, used to test the engine without real children.

A synthetic child has a hidden error profile, for example
    {"visual:b-d": 0.8, "suffix": 0.7}
meaning: reads b/d wrong 80% of the time and drops endings 70% of the time.
It "reads" a sentence by applying those mistakes to the words.

If the engine is right, it should find the hidden profile from the child's
answers alone. evaluate.py runs hundreds of these children and measures how
often the hidden patterns are found (recall) and how often the engine reports
something that was not there (false alarms).
"""
import random

from .graphemes import blends, matches, segment, stems, suffix_of, word_opportunities
from .lexicon import FUNCTION_WORDS, LEXICON, tokenize

DIGRAPH_REDUCE = {"sh": "s", "ch": "c", "th": "t", "wh": "w", "ck": "k", "ph": "p", "ng": "n", "qu": "q"}
VOWEL_SWAP = {"a": "e", "e": "i", "i": "e", "o": "u", "u": "o"}

# Hidden patterns a synthetic child can have
POOL = ["visual:b-d", "digraph", "blend", "split", "suffix", "short_vowel", "vowel_team",
        "omit:function", "word_order", "final_consonant", "reversal:word"]


class SyntheticChild:
    def __init__(self, profile, rng=None, noise=0.02, learn_rate=0.0):
        self.profile = dict(profile)
        self.rng = rng or random.Random()
        self.noise = noise
        self.learn_rate = learn_rate

    def _hit(self, key):
        return self.rng.random() < self.profile.get(key, 0.0)

    def _word(self, w):
        opps = word_opportunities(w)
        for key in self.profile:
            if not any(matches(k, key) for k in opps):
                continue
            if not self._hit(key):
                continue
            out = self._apply(key, w)
            if out and out != w:
                return out
        if self.rng.random() < self.noise and len(w) > 3:
            i = self.rng.randrange(len(w))
            return w[:i] + w[i + 1:]
        return w

    def _apply(self, key, w):
        gs = segment(w)
        if key.startswith("visual:"):
            a, b = key.split(":")[1].split("-")
            return "".join(b if c == a else a if c == b else c for c in w)
        if key.startswith("digraph"):
            for g in gs:
                if g.kind == "digraph" and g.text in DIGRAPH_REDUCE and matches(f"digraph:{g.text}", key):
                    return w[:g.start] + DIGRAPH_REDUCE[g.text] + w[g.start + 2:]
        if key.startswith("vowel_team"):
            for g in gs:
                if g.kind == "vowel_team":
                    return w[:g.start] + g.text[0] + w[g.start + 2:]
        if key.startswith("short_vowel"):
            for g in gs:
                if g.kind == "vowel" and not g.tag:
                    return w[:g.start] + VOWEL_SWAP[g.text] + w[g.start + 1:]
        if key.startswith("blend"):
            for b in blends(gs):
                i = w.find(b)
                if i == 0:  # initial: drop s from s-blends, else the second letter (frog -> fog)
                    drop = 0 if b[0] == "s" else 1
                else:       # final: drop the first letter (hand -> had, best -> bet)
                    drop = 0
                return w[:i + drop] + w[i + drop + 1:]
        if key.startswith("split") and w.endswith("e"):
            return w[:-1]
        if key.startswith("suffix"):
            suf = suffix_of(w)
            if suf:
                real = [s for s in stems(w, suf) if s in LEXICON]
                return real[0] if real else w[: -len(suf)]
        if key == "final_consonant":
            last = [g for g in gs if g.position == "final" and g.kind == "consonant" and not g.blend]
            if last:
                g = last[0]
                return w[:g.start] + w[g.start + 1:]
        if key == "reversal:word" and w[::-1] in LEXICON:
            return w[::-1]
        return w

    def read(self, sentence):
        out = []
        for w in tokenize(sentence):
            if w in FUNCTION_WORDS and self._hit("omit:function"):
                continue
            out.append(self._word(w))
        if len(out) >= 3 and self._hit("word_order"):
            i = self.rng.randrange(len(out) - 1)
            out[i], out[i + 1] = out[i + 1], out[i]
        return " ".join(out)

    def practise(self, sentence):
        """Reading a practice sentence makes the child a little better at what it contains."""
        said = self.read(sentence)
        if self.learn_rate:
            opps = [k for w in tokenize(sentence) for k in word_opportunities(w)]
            for key in self.profile:
                n = sum(1 for k in opps if matches(k, key))
                self.profile[key] *= (1 - self.learn_rate) ** n
        return said


def random_child(rng, n_patterns=2):
    keys = rng.sample(POOL, n_patterns)
    return {k: round(rng.uniform(0.6, 0.9), 2) for k in keys}
