# LEO Adaptive Engine (experimental)

This is a second, separate backend. It does not change or import anything from `backend/`.
It runs on its own port, 5001, and keeps its own data in `backend_experimental/data/`.

It follows the same steps a reading teacher would:

1. Give the child a few sentences that test many different skills.
2. Find exactly what went wrong in each word: "read b as d at the start of the word", "turned sh into s", "ignored the magic e", "left off -ed".
3. Count how often each skill failed **compared with how often it was tested**, and keep only the mistakes that repeat (patterns).
4. Choose or generate new sentences that are full of the weak skills, plus a drill that matches the exact mistake (bad/dad for b and d, cap/cape for magic e).
5. Check the practice answers, update the mastery estimate, and repeat.

The engine does not use a trained machine learning model. Each step is a named algorithm, and every one is written out in plain Python in this folder.

## Run it

```
cd backend_experimental
python -m venv .venv
.venv\Scripts\activate          (Windows)   or   source .venv/bin/activate
pip install -r requirements.txt

python app.py                   # open http://localhost:5001 for the playground page
python demo.py --simulate       # full loop in the terminal with a synthetic child
python demo.py                  # same loop, you type what the child read
python evaluate.py              # accuracy report with 300 synthetic children
python -m pytest tests -q       # 10 tests
```

## Algorithms, and where they are

| Step | Algorithm | File |
|---|---|---|
| Split words into sound units (sh, ee, igh, a_e) | Longest match grapheme segmentation with split digraph and blend rules | `leo_adaptive/graphemes.py` |
| Line up expected and spoken words, and letters inside a word | Weighted Damerau-Levenshtein (optimal string alignment), dynamic programming with backtrace | `leo_adaptive/align.py` |
| Describe each mistake | Rule-based classifier over the aligned graphemes (mirror letter, reduced digraph, dropped blend sound, magic e, suffix, reversal, transposition, sound-alike spelling) | `leo_adaptive/errors.py` |
| Decide which mistakes are real patterns | Beta-Binomial posterior with a lower confidence bound | `leo_adaptive/patterns.py` |
| Track learning over time | Bayesian Knowledge Tracing (Corbett and Anderson, 1994) | `leo_adaptive/bkt.py` |
| Pick the first test sentences | Greedy weighted set cover (multi-cover per skill family) | `leo_adaptive/curator.py` |
| Make new practice sentences | Weighted template filling (words that contain the weak skill are picked more often) | `leo_adaptive/generator.py` |
| Find word pairs for drills | Minimal pair search by grapheme substitution over the word list | `leo_adaptive/generator.py` |
| Pick a varied practice set | Relevance scoring plus Maximal Marginal Relevance (Carbonell and Goldstein, 1998) with Jaccard similarity | `leo_adaptive/curator.py` |
| Test without children | Synthetic children with hidden error profiles | `leo_adaptive/simulate.py`, `evaluate.py` |

## How it differs from the main backend

| | Main backend (`backend/`) | Experimental (`backend_experimental/`) |
|---|---|---|
| Unit of analysis | Whole word | Grapheme (sound unit) inside the word |
| Error labels | 7 types (reversal, phonetic, near miss ...) | 70+ skill keys (`visual:b-d`, `digraph:sh`, `blend:st`, `split:a_e`, `suffix:ed` ...) with mode, detail and position |
| What counts as weak | Lowest domain score | Error rate per skill given how often it was tested, with a confidence bound |
| Practice | Pick 1 to 3 fixed games | New sentences chosen or generated for the exact weak skills, plus matching drills |
| Learning over time | Level up and down by round score | Bayesian Knowledge Tracing per skill |

## Results (`python evaluate.py`, 300 synthetic children)

See `evaluation_results.txt` for the full output. With 2 hidden patterns per child:

* After the 8 diagnostic sentences, the engine found about 84% of hidden patterns, and 99% of what it reported was real.
* After one practice round, it found about 87%.
* Its practice sentences contained about 2 times more chances to practise the child's weak skills than random sentences from the same bank.

Limits worth stating: these are synthetic children, not real ones. Patterns with very few chances in 8 sentences (magic e, word order) are found less often until practice adds more evidence. Typed or speech-recognised text is the input, so speech recognition errors still pass through.

## API

| Method | Path | Body or query | Returns |
|---|---|---|---|
| GET | `/api/v2/health` | | engine info |
| GET | `/api/v2/diagnostic` | `learner`, `n` | sentences |
| POST | `/api/v2/evaluate` | `learner`, `expected`, `response`, `mode` | word rows, mistakes, skill observations |
| GET | `/api/v2/profile/<learner>` | | patterns, insights, mastery |
| GET | `/api/v2/practice/<learner>` | `k` | target skills, curated sentences, drills |
| POST | `/api/v2/reset/<learner>` | | ok |
| POST | `/api/v2/analyse` | `expected`, `response` | same as evaluate, nothing saved |

Example:

```
POST /api/v2/evaluate
{"learner": "child-1", "expected": "The big dog ran to the park.", "response": "the dig bog ran the bark"}
```

finds `visual:b-d` (b>d) in big, `visual:b-d` (d>b) in dog, `omit:function` for "to", and `visual:b-p` (p>b) in park.
