"""Run with:  python -m pytest tests -q   (from the backend_experimental folder)"""
import random

from leo_adaptive.align import align, similarity
from leo_adaptive.bkt import update
from leo_adaptive.curator import diagnostic, practice_plan
from leo_adaptive.errors import analyse_attempt, analyse_word
from leo_adaptive.generator import contrast_pairs
from leo_adaptive.graphemes import segment, word_opportunities
from leo_adaptive.learner import Learner
from leo_adaptive.patterns import beta_stats
from leo_adaptive.simulate import SyntheticChild


def features(e, o):
    return [(x["feature"], x["mode"], x["detail"]) for x in analyse_word(e, o)]


def test_segmentation():
    assert [g.text for g in segment("sheep")] == ["sh", "ee", "p"]
    assert [g.text for g in segment("night")] == ["n", "igh", "t"]
    cake = segment("cake")
    assert cake[1].tag == "a_e" and cake[3].kind == "silent_e"
    assert segment("stop")[0].blend == "st"


def test_alignment_finds_transposition():
    _, ops = align("from", "form", trans_cost=0.7)
    assert ("trans", 1, 1) in ops
    assert similarity("ship", "sip") == 0.75


def test_word_level_mistakes():
    assert features("dog", "bog") == [("visual:b-d", "mirror", "d>b")]
    assert features("ship", "sip") == [("digraph:sh", "reduced", "sh>s")]
    assert features("stop", "top") == [("blend:st", "reduced", "st>t")]
    assert features("cake", "cak") == [("split:a_e", "dropped_e", "a_e>")]
    assert features("jumped", "jump") == [("suffix:ed", "dropped", "-ed>")]
    assert features("was", "saw") == [("reversal:word", "whole_word", "was>saw")]
    assert features("phone", "fone") == [("digraph:ph", "sound_alike", "ph>f")]
    assert features("from", "form") == [("transposition", "swap", "ro>or")]


def test_sentence_level_mistakes():
    r = analyse_attempt("The dog ran to the park.", "the dog ran the park")
    assert [e["feature"] for e in r["errors"]] == ["omit:function"]
    r = analyse_attempt("The dog ran to the park.", "dog the ran to the park")
    assert [e["feature"] for e in r["errors"]] == ["word_order"]
    assert analyse_attempt("The dog ran.", "the dog ran")["accuracy"] == 1.0


def test_observations_count_tests_and_failures():
    r = analyse_attempt("bed", "deb")  # whole word reversed: letters not scored
    keys = {k for k, _ in r["observations"]}
    assert "visual:b-d" not in keys
    r = analyse_attempt("bed", "bad")
    assert ["short_vowel:e", 0] in r["observations"]
    assert ["visual:b-d", 1] in r["observations"]
    assert word_opportunities("bed")["visual:b-d"] == 2


def test_beta_needs_evidence():
    _, low_one = beta_stats(1, 1)
    _, low_many = beta_stats(8, 10)
    assert low_one < 0.15 < low_many


def test_bkt_moves_the_right_way():
    assert update(0.5, True) > 0.5
    assert update(0.5, False) < 0.5


def test_minimal_pairs_are_real_words():
    pairs = contrast_pairs("b", "d", limit=50)
    assert ("bad", "dad") in pairs or ("big", "dig") in pairs


def test_engine_finds_hidden_pattern_and_targets_it():
    rng = random.Random(11)
    child = SyntheticChild({"visual:b-d": 0.85}, rng, noise=0)
    learner = Learner("test")
    for s in diagnostic(8, rng):
        learner.record(s, child.read(s))
    profile = learner.profile()
    assert profile["patterns"][0]["key"] == "visual:b-d"
    plan = practice_plan(profile, k=5, seen=learner.data["seen"], rng=rng)
    assert len(plan["sentences"]) == 5
    assert all("visual:b-d" in s["practises"] for s in plan["sentences"])
    assert plan["drills"][0]["type"] == "minimal_pairs"


def test_no_pattern_for_a_good_reader():
    rng = random.Random(3)
    child = SyntheticChild({}, rng, noise=0)
    learner = Learner("good")
    for s in diagnostic(8, rng):
        learner.record(s, child.read(s))
    assert learner.profile()["patterns"] == []
