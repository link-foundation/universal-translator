"""Rosetta Code 344 and 2208. Custom comparison and stable sorting."""

from functools import cmp_to_key
from operator import itemgetter


def compare_words(left, right):
    if len(left) != len(right):
        return len(right) - len(left)
    a, b = left.lower(), right.lower()
    return (a > b) - (a < b)


def by_column(rows, column):
    # The built-in sorted() is stable, preserving input order for equal keys.
    # https://docs.python.org/3/library/functions.html#sorted
    return sorted(rows, key=itemgetter(column))


if __name__ == "__main__":
    words = ["Zoo", "pear", "ant", "Apple", "ANT", "Plum", "a"]
    rows = [
        ("UK", "London"),
        ("US", "New York"),
        ("US", "Birmingham"),
        ("UK", "Birmingham"),
    ]
    print(*sorted(words, key=cmp_to_key(compare_words)))
    for column, heading in [(1, "By city"), (0, "By country")]:
        print(heading)
        for row in by_column(rows, column):
            print(*row)
