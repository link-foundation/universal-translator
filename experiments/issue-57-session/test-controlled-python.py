"""Mutation checks for the hand-authored Python fixture subset."""
import runpy
import unittest
from pathlib import Path


builder = runpy.run_path(str(Path(__file__).with_name("controlled-python.py")))
Sentences = builder["Sentences"]
Unsupported = builder["Unsupported"]


class SentenceTests(unittest.TestCase):
    def test_matrix_requires_stable_width_and_two_indices(self):
        make = "height = 2\nwidth = 2\ntable = [[0] * width for _ in range(height)]\n"
        rows = Sentences().program(make + "print(table[1][1])")
        self.assertEqual(rows[-1][2]["value"][1]["index"][0], "add")
        for mutation in ("width += 1", "print(table)", "print(table[0])", "table[0] = [1]"):
            with self.subTest(mutation=mutation), self.assertRaises(Unsupported):
                Sentences().program(make + mutation)

    def test_changed_helper_and_unsupported_statements_fail_the_page(self):
        for source in (
            "def ut_scalar_length(text): return 1",
            "print(0)\ntry: print(1)\nexcept: pass",
            "print(f'{42!r}')",
            "def f(a, b): return b\nf(b=print(1), a=2)",
        ):
            with self.subTest(source=source), self.assertRaises(Unsupported):
                Sentences().program(source)


if __name__ == "__main__":
    unittest.main()
