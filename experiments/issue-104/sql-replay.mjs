// Run from the repository root with Bun and Python 3.
import { readFileSync } from 'node:fs';
import {
  checkedTranslation,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const replay = String.raw`
import json
import sqlite3
import sys

sql, runs = json.load(sys.stdin)
for run in runs:
    db = sqlite3.connect(':memory:')
    source = run["files"][run["stdinFile"]] if "stdinFile" in run else run.get("input", "")
    chars = iter(source)
    lines = iter(source.splitlines())
    output = []
    draws = run.get("randomDraws", {})
    tape = iter(draws.get("values", []))
    def draw(limit):
        assert limit == draws["bound"]
        return next(tape)
    db.create_function("ut_read_character", 0, lambda: next(chars, ""))
    db.create_function("ut_read_line", 0, lambda: next(lines, ""))
    db.create_function("ut_random_below", 1, draw)
    db.create_function("ut_compare", 2, lambda a, b: (a > b) - (a < b))
    db.create_function("ut_join", -1, lambda *args: "".join(map(str, args)))
    db.create_function("ut_emit", 1, lambda line: output.append(str(line) + "\n"))
    list(db.execute(sql))
    assert "".join(output) == run["stdout"], (run, output)
    assert list(tape) == []
    db.close()
`;

const engine = javascriptEngine();
for (const id of [11500, 11933, 6102, 6114, 6833]) {
  const fixture = JSON.parse(
    readFileSync(`examples/rosetta/${id}.json`, 'utf8')
  );
  const sources = { javascript: fixture.source };
  if ([11500, 11933].includes(id)) {
    Object.assign(sources, fixture.sources);
  }
  for (const [from, source] of Object.entries(sources)) {
    const sql = checkedTranslation(engine, source, from, 'sql');
    checkedTranslation(engine, sql, 'sql', 'javascript');
    const result = Bun.spawnSync(['python3', '-c', replay], {
      stdin: Buffer.from(JSON.stringify([sql, fixture.runs])),
    });
    if (result.exitCode !== 0) {
      throw new Error(result.stderr.toString());
    }
    console.log(id, from, 'PASS', fixture.runs.length, 'SQLite replays');
  }
}
