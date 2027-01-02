"""Cross-check the calendar and counter fixtures outside the translators."""

import calendar
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
from tempfile import TemporaryDirectory


def reference(year):
    months = []
    sunday = calendar.Calendar(calendar.SUNDAY)
    for month in range(1, 13):
        weeks = sunday.monthdayscalendar(year, month)
        weeks += [[0] * 7] * (6 - len(weeks))
        months.append([
            f"{month:02d}/{year:04d}".center(20),
            "Su Mo Tu We Th Fr Sa",
            *(" ".join(f"{d:2}" if d else "  " for d in week) for week in weeks),
        ])
    result = ["[ART]"]
    for index in range(0, 12, 3):
        for row in zip(*months[index:index+3]):
            result.append("".join(f"  {panel}  " for panel in row))
        result.append("")
    assert len(result) <= 43 and max(map(len, result)) <= 80
    return "".join(f"{n}\n" for line in result for n in [*map(ord, line), 0x110000])


def check(page, cases, old, expected):
    fixture = json.loads(Path(f"examples/rosetta/{page}.json").read_text())
    sources = fixture["sources"]
    golden = fixture["runs"][0]["stdout"]
    assert golden == expected(cases[0])
    with TemporaryDirectory() as folder:
        binary = Path(folder) / "test"
        subprocess.run(["cc", "-ftrapv", "-x", "c", "-", "-o", binary],
                       input=sources["c"], text=True, check=True)
        assert subprocess.check_output([binary], text=True) == golden
    with sqlite3.connect(":memory:") as db:
        assert "".join(f"{n}\n" for n, in db.execute(sources["sql"])) == golden
    for value in cases:
        for program, cmd, (literal, replacement) in zip(
            [fixture["source"], sources["python"]],
            [["bun", "--smol", "-e"], [sys.executable, "-c"]], old,
        ):
            assert program.count(literal) == 1
            code = program.replace(literal, replacement(value))
            assert subprocess.check_output([*cmd, code], text=True) == expected(value)
    print(page, "C -ftrapv, SQLite and independent JS/Python cases passed", cases)


check(7198, [1969, 1, 1583, 1900, 2000, 2024, 2100, 9999],
      [("1969", str), ("1969", str)], reference)
check(6688, [8, 1, 3, 9], [("sequence(8)", lambda n: f"sequence({n})"),
                           ("256", lambda n: str(2**n))],
      lambda n: "".join(f"{i}\n" for i in range(1, 2**n)))
