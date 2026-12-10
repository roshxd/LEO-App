"""
Weighted Damerau-Levenshtein alignment with backtrace.

Classic Levenshtein only returns a number (how many edits). To find WHICH
letters or words went wrong we also need the path through the cost table,
so this keeps the full table and walks back from the bottom right corner.

The weights encode reading knowledge:
  * swapping b for d costs less than swapping b for s (mirror letters)
  * swapping two vowels costs less than swapping a vowel for a consonant
  * swapping two neighbours (from -> form) is one cheap transposition
so the cheapest path is also the most likely explanation of the mistake.

Algorithm: optimal string alignment distance (Damerau 1964, Levenshtein 1966),
dynamic programming, O(n x m) time and memory.
"""

EQ, SUB, DEL, INS, TRANS = "equal", "sub", "del", "ins", "trans"
_EPS = 1e-9


def align(a, b, sub_cost=lambda x, y: 1.0, ins_cost=1.0, del_cost=1.0, trans_cost=None):
    """
    Align sequence a (expected) to sequence b (observed).

    Returns (distance, ops) where ops is a list of tuples:
        ("equal", i, j)  a[i] == b[j]
        ("sub", i, j)    a[i] was replaced by b[j]
        ("del", i, None) a[i] is missing from b
        ("ins", None, j) b[j] was added
        ("trans", i, j)  a[i], a[i+1] appear swapped as b[j], b[j+1]
    """
    n, m = len(a), len(b)
    d = [[0.0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        d[i][0] = d[i - 1][0] + del_cost
    for j in range(1, m + 1):
        d[0][j] = d[0][j - 1] + ins_cost

    for i in range(1, n + 1):
        for j in range(1, m + 1):
            same = a[i - 1] == b[j - 1]
            best = d[i - 1][j - 1] + (0.0 if same else sub_cost(a[i - 1], b[j - 1]))
            best = min(best, d[i - 1][j] + del_cost, d[i][j - 1] + ins_cost)
            if (trans_cost is not None and i > 1 and j > 1 and a[i - 1] == b[j - 2]
                    and a[i - 2] == b[j - 1] and a[i - 1] != a[i - 2]):
                best = min(best, d[i - 2][j - 2] + trans_cost)
            d[i][j] = best

    # Walk back. Preference order: equal, transposition, substitution, deletion, insertion.
    ops, i, j = [], n, m
    while i > 0 or j > 0:
        here = d[i][j]
        if i > 0 and j > 0 and a[i - 1] == b[j - 1] and abs(here - d[i - 1][j - 1]) < _EPS:
            ops.append((EQ, i - 1, j - 1)); i -= 1; j -= 1
        elif (trans_cost is not None and i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]
              and a[i - 1] != a[i - 2] and abs(here - (d[i - 2][j - 2] + trans_cost)) < _EPS):
            ops.append((TRANS, i - 2, j - 2)); i -= 2; j -= 2
        elif i > 0 and j > 0 and abs(here - (d[i - 1][j - 1] + sub_cost(a[i - 1], b[j - 1]))) < _EPS:
            ops.append((SUB, i - 1, j - 1)); i -= 1; j -= 1
        elif i > 0 and abs(here - (d[i - 1][j] + del_cost)) < _EPS:
            ops.append((DEL, i - 1, None)); i -= 1
        else:
            ops.append((INS, None, j - 1)); j -= 1
    ops.reverse()
    return d[n][m], ops


def edit_distance(a, b):
    """Plain Damerau-Levenshtein distance with unit costs."""
    return align(a, b, trans_cost=1.0)[0]


def similarity(a, b):
    """1 - distance / longest length, between 0 and 1."""
    longest = max(len(a), len(b))
    return 1.0 if longest == 0 else 1.0 - edit_distance(a, b) / longest


def jaccard(x, y):
    """|x ∩ y| / |x ∪ y| for two sets (used to keep practice sentences varied)."""
    x, y = set(x), set(y)
    return len(x & y) / len(x | y) if x | y else 0.0
