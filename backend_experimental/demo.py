"""
Command line demo of the full loop.

    python demo.py              you type what the child read
    python demo.py --simulate   a synthetic child who mixes up b/d and drops -ed endings

Loop: diagnostic sentences -> mistakes found -> patterns mined -> curated
practice -> practice answers -> patterns and mastery updated.
"""
import argparse
import random

from leo_adaptive.curator import diagnostic, practice_plan
from leo_adaptive.learner import Learner
from leo_adaptive.simulate import SyntheticChild

LINE = "-" * 72


def show_attempt(result):
    marks = []
    for w in result["words"]:
        if w["status"] == "correct":
            marks.append(w["expected"])
        elif w["status"] == "omitted":
            marks.append(f"[{w['expected']} skipped]")
        elif w["status"] == "inserted":
            marks.append(f"[+{w['observed']}]")
        elif w["status"] == "moved":
            marks.append(f"<{w['expected']}>")
        else:
            marks.append(f"[{w['expected']} -> {w['observed']}]")
    print("   ", " ".join(marks))
    for e in result["errors"]:
        where = f" ({e['position']})" if e.get("position") else ""
        print(f"      - {e['feature']:<20} {e['mode']:<12} {e['detail']}{where}")
    if not result["errors"]:
        print("      no mistakes")


def show_profile(profile):
    print(LINE)
    print(f"PATTERNS after {profile['attempts']} sentences (word accuracy {profile['accuracy']:.0%})")
    if not profile["patterns"]:
        print("   none yet: not enough repeated mistakes")
    for p in profile["patterns"]:
        print(f"   * {p['key']:<18} {p['errors']}/{p['opportunities']} failed, "
              f"error rate {p['posterior']:.0%} (at least {p['lower']:.0%}), mastery {p.get('mastery', 0):.2f}")
        print(f"     {p['insight']}")
    extra = profile["insights"][len(profile["patterns"]):]
    for line in extra:
        print(f"   > {line}")


def show_plan(plan):
    print(LINE)
    print("CURATED PRACTICE")
    for s in plan["sentences"]:
        print(f"   {s['text']:<48} {s['why']}  [{s['source']}]")
        print(f"   {'':<48} focus: {', '.join(s['focus_words'])}")
    for d in plan["drills"]:
        print(f"\n   DRILL for {d['pattern']}: {d['title']} ({d['type']})")
        print(f"   {d['instruction']}")
        if d.get("pairs"):
            print("   pairs:", ", ".join(f"{a}/{b}" for a, b in d["pairs"][:6]))
        for item in (d.get("items") or [])[:2]:
            print("   ", item)
        if d.get("words"):
            print("   words:", ", ".join(d["words"]))


def run(read, rounds, rng):
    learner = Learner("demo-cli")
    print(LINE)
    print("DIAGNOSTIC: sentences picked to test every skill family")
    for s in diagnostic(8, rng):
        print(f"\n  {s}")
        said = read(s, practice=False)
        print(f"  read: {said}")
        show_attempt(learner.record(s, said))
    for r in range(1, rounds + 1):
        profile = learner.profile()
        show_profile(profile)
        plan = practice_plan(profile, k=5, seen=learner.data["seen"], rng=rng)
        show_plan(plan)
        print(LINE)
        print(f"PRACTICE ROUND {r}")
        for s in plan["sentences"]:
            print(f"\n  {s['text']}")
            said = read(s["text"], practice=True)
            print(f"  read: {said}")
            show_attempt(learner.record(s["text"], said, mode="practice"))
    show_profile(learner.profile())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--simulate", action="store_true")
    ap.add_argument("--rounds", type=int, default=2)
    ap.add_argument("--seed", type=int, default=7)
    args = ap.parse_args()
    rng = random.Random(args.seed)

    if args.simulate:
        child = SyntheticChild({"visual:b-d": 0.8, "suffix": 0.8}, rng, learn_rate=0.04)
        print("Synthetic child: reads b/d wrong 80% of the time, drops endings 80% of the time.")
        print("The engine is not told this. It has to find it from the answers.")
        read = lambda s, practice: child.practise(s) if practice else child.read(s)
    else:
        print("Type exactly what the child read (press Enter on its own to type the sentence correctly).")
        def read(s, practice):
            said = input("  child read > ").strip()
            return said or s
    run(read, args.rounds, rng)


if __name__ == "__main__":
    main()
