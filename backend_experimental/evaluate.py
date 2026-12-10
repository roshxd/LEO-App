"""
Offline evaluation with synthetic children.

    python evaluate.py            # 300 children, prints a report
    python evaluate.py --children 1000 --seed 7

Experiment 1  Pattern detection
    Each synthetic child gets 2 hidden patterns (for example b/d mirror errors
    and dropped endings). The child reads the 8 diagnostic sentences. We check
    how many hidden patterns the engine reports (recall) and how many reported
    patterns were never hidden (false alarms).

Experiment 2  Targeted practice
    For the same children, compare the practice sentences the engine picks with
    random sentences from the bank: how many chances to practise the child's
    real weak skills does each set contain?

Experiment 3  Improvement over practice rounds
    Children who slowly learn while practising. Track their real error rate
    and the engine's mastery estimate across 6 rounds.
"""
import argparse
import random
import statistics

from leo_adaptive.curator import diagnostic, practice_plan, sentence_opportunities
from leo_adaptive.graphemes import family, matches
from leo_adaptive.learner import Learner
from leo_adaptive.lexicon import SENTENCE_BANK
from leo_adaptive.simulate import SyntheticChild, random_child


def same_pattern(hidden, found):
    """A found pattern matches a hidden one if it is the same key or the same family."""
    if found == hidden or matches(found, hidden) or matches(hidden, found):
        return True
    return family(found) == family(hidden)


def experiment_detection(n, rng, rounds_after=1):
    stats = {"after diagnostic": [0, 0, 0, 0], f"after {rounds_after} practice round": [0, 0, 0, 0]}
    density_engine, density_random = [], []
    for _ in range(n):
        hidden = random_child(rng)
        child = SyntheticChild(hidden, rng)
        learner = Learner("sim")
        for s in diagnostic(8, rng):
            learner.record(s, child.read(s))

        def score(label):
            found = [p["key"] for p in learner.profile()["patterns"]]
            hits = sum(1 for h in hidden if any(same_pattern(h, f) for f in found))
            false = sum(1 for f in found if not any(same_pattern(h, f) for h in hidden))
            row = stats[label]
            row[0] += hits; row[1] += len(hidden); row[2] += false; row[3] += len(found)
        score("after diagnostic")

        plan = practice_plan(learner.profile(), k=5, seen=learner.data["seen"], rng=rng)
        picked = [s["text"] for s in plan["sentences"]]
        randoms = rng.sample(SENTENCE_BANK, len(picked)) if picked else []

        def density(sentences):
            total = 0
            for s in sentences:
                opps = sentence_opportunities(s)
                total += sum(c for k, c in opps.items() for h in hidden if matches(k, h))
            return total / max(1, len(sentences))
        if picked and plan["targets"]:
            density_engine.append(density(picked))
            density_random.append(density(randoms))

        for _ in range(rounds_after):
            for s in picked:
                learner.record(s, child.read(s), mode="practice")
        score(f"after {rounds_after} practice round")
    return stats, density_engine, density_random


def experiment_learning(n, rng, rounds=6):
    real, estimate, rate = ([[] for _ in range(rounds + 1)] for _ in range(3))
    for _ in range(n):
        hidden = {"visual:b-d": 0.85}
        child = SyntheticChild(hidden, rng, learn_rate=0.01)
        learner = Learner("sim")
        for s in diagnostic(8, rng):
            learner.record(s, child.read(s))
        def note(r):
            real[r].append(child.profile["visual:b-d"])
            estimate[r].append(learner.data["mastery"].get("visual:b-d", 0.0))
            rate[r].append(learner.profile()["skills"].get("visual:b-d", {}).get("rate", 0.0))
        note(0)
        for r in range(1, rounds + 1):
            plan = practice_plan(learner.profile(), k=5, seen=learner.data["seen"], rng=rng)
            for s in plan["sentences"]:
                learner.record(s["text"], child.practise(s["text"]), mode="practice")
            note(r)
    return [(r, statistics.mean(real[r]), statistics.mean(rate[r]), statistics.mean(estimate[r]))
            for r in range(rounds + 1)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--children", type=int, default=300)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()
    rng = random.Random(args.seed)

    print(f"Experiment 1: pattern detection, {args.children} synthetic children, 2 hidden patterns each\n")
    stats, d_engine, d_random = experiment_detection(args.children, rng)
    for label, (hits, hidden, false, found) in stats.items():
        recall = hits / hidden
        precision = (found - false) / found if found else 0
        print(f"  {label:28s} recall {recall:6.1%}   precision {precision:6.1%}   "
              f"false alarms per child {false / args.children:.2f}")

    print("\nExperiment 2: practice sentence targeting")
    print(f"  chances to practise the child's weak skills per sentence")
    print(f"    engine picked  {statistics.mean(d_engine):.2f}")
    print(f"    random picked  {statistics.mean(d_random):.2f}")
    print(f"    ratio          {statistics.mean(d_engine) / statistics.mean(d_random):.1f}x")

    print("\nExperiment 3: a child who mixes up b/d (85%) and learns a little from each practice sentence")
    print("  round   hidden error rate   error rate the engine measured   BKT P(known)")
    for r, real, seen, est in experiment_learning(max(20, args.children // 10), rng):
        print(f"  {r:5d}   {real:17.1%}   {seen:30.1%}   {est:12.2f}")


if __name__ == "__main__":
    main()
