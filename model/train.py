"""Trains the term finder on model/data/terms.csv and writes src/core/terms.json.

Each book is tested with a model that learned only from the other two, so the score is for a subject it never saw.
"""

import json
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression

ROOT = Path(__file__).parent.parent
BOOKS = ("Physics", "Business", "Statistics")
source = ROOT / "model/data/terms.csv"
names = source.open().readline().strip().split(",")[:-4]
table = np.genfromtxt(source, delimiter=",", skip_header=1)
signals, count, book, chapter, right = table[:, :-4], table[:, -4], table[:, -3], table[:, -2], table[:, -1]


def fit(rows: np.ndarray) -> LogisticRegression:
    return LogisticRegression(max_iter=5000).fit(signals[rows], right[rows])


def precision(score: np.ndarray, rows: np.ndarray, first: int = 10) -> float:
    """Of the first ten terms of a chapter, how many are in its glossary? A chapter with fewer is judged by its own number."""
    shares = []
    for one in np.unique(chapter[rows]):
        mine = np.flatnonzero(rows & (chapter == one))
        size = int(min(first, right[mine].sum()))
        if size:
            shares.append(right[mine[np.argsort(-score[mine], kind="stable")[:size]]].mean())
    return float(np.mean(shares))


report = {}
often, rare = signals[:, names.index("often")], signals[:, names.index("rare")]
for number, name in enumerate(BOOKS):
    test = book == number
    score = np.zeros(len(right))
    score[test] = fit(~test).decision_function(signals[test])
    report[name] = {"most frequent": precision(count, test), "frequent and rare": precision((1 + often) * rare**2, test), "model": precision(score, test)}
    print(name, {key: f"{value:.0%}" for key, value in report[name].items()})

final = fit(np.ones(len(right), bool))
weights = {name: round(float(w), 3) for name, w in zip(names, final.coef_[0], strict=True)}
print(weights)
(ROOT / "src/core/terms.json").write_text(json.dumps({"bias": round(float(final.intercept_[0]), 3), "weights": weights}, indent=2) + "\n", encoding="utf-8")
(ROOT / "model/report.json").write_text(json.dumps({k: {n: round(v * 100) for n, v in r.items()} for k, r in report.items()}, indent=2) + "\n", encoding="utf-8")
