"""Cross-check the calendar and counter fixtures outside the translators."""

import calendar
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
from tempfile import TemporaryDirectory


def layout(year, printer=False):
    panels = 6 if printer else 3
    margin = ' ' if printer else '  '
    months = []
    sunday = calendar.Calendar(calendar.SUNDAY)
    for month in range(1, 13):
        weeks = sunday.monthdayscalendar(year, month)
        weeks += [[0] * 7] * (6 - len(weeks))
        months.append([
            f"{month:02d}/{year:04d}".center(20),
            "SU MO TU WE TH FR SA" if printer else "Su Mo Tu We Th Fr Sa",
            *(" ".join(f"{d:2}" if d else "  " for d in week) for week in weeks),
        ])
    result = ["[ART]"]
    for index in range(0, 12, panels):
        for row in zip(*months[index:index+panels]):
            result.append("".join(f"{margin}{panel}{margin}" for panel in row))
        result.append("")
    assert len(result) <= 43 and max(map(len, result)) == (132 if printer else 72)
    return result


def reference(year, printer=False):
    result = layout(year, printer)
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


years = [1969, 1, 1583, 1900, 2000, 2024, 2100, 9999]
check(7198, years, [("1969", str), ("1969", str)], reference)
check(7210, years, [("1969", str), ("1969", str)], lambda y: reference(y, True))
check(6688, [8, 1, 3, 9], [("sequence(8)", lambda n: f"sequence({n})"),
                           ("256", lambda n: str(2**n))],
      lambda n: "".join(f"{i}\n" for i in range(1, 2**n)))

source = Path("examples/rosetta/calendar.f90").read_text()
assert source == source.upper()
with TemporaryDirectory() as directory:
    program = Path(directory) / "calendar.f90"
    binary = program.with_suffix("")
    program.write_text(source.replace("CALL CALENDAR(1969)", "\n".join(
        f"CALL CALENDAR({year})" for year in years)))
    subprocess.run(["gfortran", "-std=f2008", "-fcheck=all", program, "-o", binary], check=True)
    actual = subprocess.check_output([binary], text=True).splitlines()
    assert actual == [line for year in years for line in layout(year, True)]
print("7210 uppercase Fortran output verified at 132 columns for", years)
