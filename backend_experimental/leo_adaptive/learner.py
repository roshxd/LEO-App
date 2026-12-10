"""
Learner model: every attempt, plus a mastery estimate per skill.

Stored as one JSON file per learner in data/learners/. Patterns are mined
from the most recent attempts only (a sliding window), so once a child
improves an old pattern fades out instead of following them forever.
Mastery (bkt.py) is updated after every attempt and kept for good.
"""
import json
import os
import re
import time

from . import bkt
from .errors import analyse_attempt
from .patterns import mine

WINDOW = 15            # attempts used for pattern mining
KEEP = 200             # attempts stored per learner
DATA_DIR = os.environ.get("LEO_EXP_DATA", os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "learners"))


def _path(learner_id):
    safe = re.sub(r"[^a-zA-Z0-9_-]", "_", learner_id)[:64] or "anon"
    return os.path.join(DATA_DIR, f"{safe}.json")


class Learner:
    def __init__(self, learner_id, data=None):
        self.id = learner_id
        self.data = data or {"id": learner_id, "created": time.time(), "attempts": [], "mastery": {}, "seen": []}

    # ------------------------------------------------------------ storage
    @classmethod
    def load(cls, learner_id):
        try:
            with open(_path(learner_id), encoding="utf-8") as f:
                return cls(learner_id, json.load(f))
        except FileNotFoundError:
            return cls(learner_id)

    def save(self):
        os.makedirs(DATA_DIR, exist_ok=True)
        with open(_path(self.id), "w", encoding="utf-8") as f:
            json.dump(self.data, f, indent=1)

    def reset(self):
        self.data = Learner(self.id).data
        self.save()

    # ------------------------------------------------------------ updates
    def record(self, expected, response, mode="assessment"):
        result = analyse_attempt(expected, response)
        result["mode"] = mode
        result["at"] = time.time()
        mastery = self.data["mastery"]
        for key, ok in result["observations"]:
            mastery[key] = round(bkt.update(mastery.get(key, bkt.P_INIT), bool(ok)), 4)
        self.data["attempts"] = (self.data["attempts"] + [result])[-KEEP:]
        if expected not in self.data["seen"]:
            self.data["seen"].append(expected)
        return result

    # ------------------------------------------------------------ views
    def profile(self):
        recent = self.data["attempts"][-WINDOW:]
        mined = mine(recent)
        mastery = self.data["mastery"]
        for p in mined["patterns"]:
            keys = p["keys"]
            p["mastery"] = round(sum(mastery.get(x, bkt.P_INIT) for x in keys) / len(keys), 3)
        # Mastered needs both: BKT is confident AND the recent error rate is low
        mined["mastery"] = {
            key: {"p_known": p, "recent_error_rate": mined["skills"][key]["rate"],
                  "mastered": p >= bkt.MASTERED and mined["skills"][key]["rate"] <= 0.10}
            for key, p in sorted(mastery.items(), key=lambda kv: kv[1])
            if mined["skills"].get(key, {}).get("opportunities", 0) >= 2
        }
        return mined
