"""
Session builder (Report Section 4.2.1).

Every session has 24 items: 6 letter, 8 word, 5 spelling and 5 sentence
items (3 sentence reading + 2 word ordering). Items come from the child's
age band, and items used in the child's last two sessions are excluded.
"""
import json
import random
from pathlib import Path

BANK_PATH = Path(__file__).resolve().parent.parent / "data" / "item_bank.json"

MIX = {"letter": 6, "word": 8, "spelling": 5, "sentence": 3, "ordering": 2}

# Intermediate order: a spelling item followed by an ordering item is shown
# side by side on one screen (items 18 + 19 and 22 + 23).
INTERMEDIATE_ORDER = ["spelling", "sentence", "sentence", "spelling", "ordering",
                      "spelling", "sentence", "spelling", "ordering", "spelling"]

_bank = None


def load_bank():
    global _bank
    if _bank is None:
        _bank = json.loads(BANK_PATH.read_text(encoding="utf-8"))["items"]
    return _bank


def band_for_age(age):
    age = int(age)
    return 1 if age <= 7 else 2 if age <= 9 else 3


def pick(pool, kind, band, count, exclude, rng):
    chosen = []
    order = [band] + [b for b in (band - 1, band + 1, band - 2, band + 2) if 1 <= b <= 3]
    for b in order:
        candidates = [i for i in pool if i["type"] == kind and i["band"] == b
                      and i["id"] not in exclude and i not in chosen]
        rng.shuffle(candidates)
        chosen += candidates[: count - len(chosen)]
        if len(chosen) == count:
            return chosen
    # Not enough fresh items: allow repeats from the child's band
    extra = [i for i in pool if i["type"] == kind and i["band"] == band and i not in chosen]
    rng.shuffle(extra)
    return chosen + extra[: count - len(chosen)]


def build_session(age, exclude_ids=(), seed=None):
    rng = random.Random(seed)
    bank = load_bank()
    band = band_for_age(age)
    exclude = set(exclude_ids)
    picked = {k: pick(bank, k, band, n, exclude, rng) for k, n in MIX.items()}

    basic = picked["letter"] + picked["word"]
    queues = {k: list(picked[k]) for k in ("spelling", "sentence", "ordering")}
    intermediate = [queues[k].pop(0) for k in INTERMEDIATE_ORDER]
    return {"band": band, "items": basic + intermediate}
