"""
Bayesian Knowledge Tracing (Corbett and Anderson, 1994).

For every skill (visual:b-d, digraph:sh, blend:st ...) the engine keeps one
number: P(known), the probability the child has mastered it. After every
chance to use the skill it is updated with Bayes' rule:

    correct answer:  P(known | correct) = P(L)(1 - S) / [P(L)(1 - S) + (1 - P(L)) G]
    wrong answer:    P(known | wrong)   = P(L) S / [P(L) S + (1 - P(L))(1 - G)]
    then learning:   P(L) = P(L | answer) + (1 - P(L | answer)) T

    P(L0)  chance the skill is known before any practice
    T      chance of learning it on each practice opportunity
    S      slip: knows it but still gets it wrong
    G      guess: does not know it but gets it right

The parameters below are standard textbook starting values. They are not
trained on data, which keeps the system explainable and needs no dataset.
"""

P_INIT = 0.55
P_TRANSIT = 0.02
P_SLIP = 0.10
P_GUESS = 0.25
MASTERED = 0.95


def update(p_known, correct, transit=P_TRANSIT, slip=P_SLIP, guess=P_GUESS):
    if correct:
        num = p_known * (1 - slip)
        posterior = num / (num + (1 - p_known) * guess)
    else:
        num = p_known * slip
        posterior = num / (num + (1 - p_known) * (1 - guess))
    return posterior + (1 - posterior) * transit


def trace(p_known, outcomes):
    """Run a list of outcomes (True/False) through update()."""
    for ok in outcomes:
        p_known = update(p_known, ok)
    return p_known
