import { translationOnly } from './translation-only.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, it } from 'test-anywhere';
import { javascriptEngine } from '../../scripts/check-rosetta.mjs';

const engine = javascriptEngine();

// Use only the committed examples and translations from the other three readers.
// Supplying lines here permits checking all plays without starting a process per turn.
function players(page) {
  const file = new URL(`../../examples/rosetta/${page}.json`, import.meta.url);
  const { source, sources } = JSON.parse(readFileSync(file, 'utf8'));
  return Object.entries({ javascript: source, ...sources }).flatMap(
    ([language, code]) => {
      const body =
        language === 'javascript'
          ? code
          : engine.translate(code, language, 'javascript');
      assert.ok(body);
      if (translationOnly) {
        return [];
      }
      const play = runInNewContext(`(function(readLine, console, Math) {
      ${body.replace(/^import .*$/gm, '')}
    })`);
      return (input, draws = []) => {
        const lines = [];
        let turn = 0;
        let draw = 0;
        const math = Object.create(Math);
        math.random = () => {
          assert.ok(draw < draws.length, 'unexpected draw');
          return draws[draw++];
        };
        play(
          () => {
            if (typeof input === 'function') {
              return input(lines.at(-1));
            }
            assert.ok(turn < input.length, 'unexpected prompt');
            return String(input[turn++]);
          },
          { log: (line) => lines.push(String(line)) },
          math
        );
        if (typeof input !== 'function') {
          assert.equal(turn, input.length);
        }
        assert.equal(draw, draws.length);
        return lines;
      };
    }
  );
}

describe('interactive games', () => {
  it('leaves 8, 4 and 0 after the computer moves on every legal Nim path', () => {
    const play = players(12312);
    for (let i = 0; i < 27; i++) {
      const moves = [
        1 + (i % 3),
        1 + (Math.floor(i / 3) % 3),
        1 + Math.floor(i / 9),
      ];
      const expected = moves.map(
        (n, j) => `Computer ${4 - n}. Tokens ${8 - j * 4}`
      );
      for (const simulate of play) {
        const lines = simulate(moves);
        assert.deepEqual(
          lines.filter((line) => line.startsWith('Computer ')),
          [...expected, 'Computer wins']
        );
      }
    }
  });

  it('reaches exactly 21 for every legal human sequence', () => {
    const play = players(12055);
    // Enumerate a game tree independently, choosing the smallest move which
    // leaves a multiple of four to play, and one when none does.
    function check(total, history, expected) {
      for (let move = 1; move <= 3 && move + total <= 21; move++) {
        const next = total + move;
        const lines = [
          ...expected,
          'Add 1, 2 or 3 (q quits)',
          `You ${move}. Total ${next}`,
        ];
        const input = [...history, move];
        if (next === 21) {
          for (const simulate of play) {
            assert.deepEqual(simulate(input), [...lines, 'You win']);
          }
        } else {
          const answer =
            [1, 2, 3].find((n) => [1, 5, 9, 13, 17, 21].includes(n + next)) ??
            1;
          const score = next + answer;
          lines.push(`Computer ${answer}. Total ${score}`);
          if (score === 21) {
            for (const simulate of play) {
              assert.deepEqual(simulate(input), [...lines, 'Computer wins']);
            }
          } else {
            check(score, input, lines);
          }
        }
      }
    }
    check(0, [], ['You start. Total 0']);
  });

  it('chooses a best response against every three-toss pattern', () => {
    const play = players(10323);
    const triples = ['HHH', 'HHT', 'HTH', 'HTT', 'THH', 'THT', 'TTH', 'TTT'];
    // Track undecided histories by their final two letters. The entire
    // undecided probability is an upper bound on the remaining wins.
    function chances(first, second) {
      let pending = new Map([['', 1]]);
      let wins = 0;
      for (let toss = 0; toss < 128; toss++) {
        const next = new Map();
        for (const [suffix, probability] of pending) {
          for (const coin of ['H', 'T']) {
            const word = suffix + coin;
            if (word === second) {
              wins += probability / 2;
            } else if (word !== first) {
              const tail = word.slice(-2);
              next.set(tail, (next.get(tail) ?? 0) + probability / 2);
            }
          }
        }
        pending = next;
      }
      return {
        wins,
        upper: wins + [...pending.values()].reduce((a, b) => a + b, 0),
      };
    }
    for (const first of triples) {
      const odds = new Map(
        triples.filter((s) => s !== first).map((s) => [s, chances(first, s)])
      );
      for (const simulate of play) {
        const draws = [...first].map((s) => (s === 'T' ? 0.75 : 0.25));
        const lines = simulate([first, 'n'], [0, ...draws]);
        const reply = lines[3].split(' ')[1];
        assert.ok(odds.has(reply));
        for (const [candidate, chance] of odds) {
          if (candidate !== reply) {
            assert.ok(
              odds.get(reply).wins > chance.upper,
              `${reply} vs ${candidate} for ${first}`
            );
          }
        }
        assert.equal(lines.at(-2), 'Score you 1 computer 0');
        const other = simulate([reply, 'n'], [0.75, ...draws, ...draws]);
        assert.equal(other[0], `Computer ${first}`);
        assert.equal(other.at(-2), 'Score you 0 computer 1');
      }
    }
  });
});

it('applies every snake, ladder and legal roll from each reachable square', () => {
  const simulate = players(11500);
  const moves = { 3: 14, 8: 20, 17: 28, 12: 4, 23: 10, 29: 19 };
  const paths = new Map([[0, []]]);
  for (const [start, path] of paths) {
    for (let roll = 1; roll <= 6; roll++) {
      const landing = start + roll;
      const end = landing > 30 ? start : (moves[landing] ?? landing);
      const rolls = [...path, roll];
      if (end !== 30 && !paths.has(end)) {
        paths.set(end, rolls);
      }
      // Player two always rolls 1 and cannot finish during a shortest path.
      const dice = rolls.flatMap((face) => [(face - 0.5) / 6, 0]);
      const commands = Array(rolls.length).fill('r');
      if (end === 30) {
        dice.pop();
      } else {
        commands.push('q');
      }
      for (const play of simulate) {
        const lines = play(commands, dice);
        assert.equal(
          lines.at(end === 30 ? -2 : -3),
          `Player 1 rolls ${roll} from ${start} to ${end}`
        );
        if (end === 30) {
          assert.equal(lines.at(-1), 'Player 1 wins');
        }
      }
    }
  }
  assert.equal(paths.size, 24);
  for (const play of simulate) {
    assert.equal(play(['x', 'q']).at(-2), 'Invalid action');
    assert.equal(play(['']).at(-1), 'r roll, q quit');
  }
});

it('reaches and solves all 31 distinct non-target bit boards', () => {
  const commands = ['1', '2', '3', 'A', 'B'];
  const target = '101001110';
  for (const play of players(9651)) {
    const starts = new Set();
    for (let n = 0; n < 32; n++) {
      const mask = n.toString(2).padStart(5, '0');
      const draws = [...target, ...mask].map((bit) => (Number(bit) + 0.5) / 2);
      const actions = commands.filter((_, i) => mask[i] === '1');
      if (!actions.length) {
        actions.push('1');
      }
      const output = play(actions, draws);
      const boardAt = (i) =>
        output
          .slice(i + 2, i + 5)
          .map((row) => row.slice(2, 5))
          .join('');
      const start = boardAt(0);
      assert.notEqual(start, target);
      starts.add(start);
      for (let move = 0; move < actions.length; move++) {
        const at = move * 6;
        assert.equal(output[at], `Moves ${move}`);
        const before = boardAt(at);
        const after = boardAt(at + 6);
        for (let cell = 0; cell < 9; cell++) {
          const row = String(1 + Math.floor(cell / 3));
          const col = 'ABC'[cell % 3];
          assert.equal(
            before[cell] !== after[cell],
            row === actions[move] || col === actions[move]
          );
        }
      }
      assert.equal(boardAt(6 * actions.length), target);
      assert.equal(output.at(-1), 'Solved');
    }
    assert.equal(starts.size, 31);
  }
});

function* arrangements(remaining, sorted = []) {
  if (remaining.length === 0) {
    yield sorted;
  }
  for (const name of remaining) {
    yield* arrangements(
      remaining.filter((value) => value !== name),
      [...sorted, name]
    );
  }
}

it('asks at most 14 comparisons for all 5,040 possible rainbow orders', () => {
  const colours = 'red orange yellow green blue indigo violet'.split(' ');
  const simulations = players(13590);
  let count = 0;
  for (const ranking of arrangements(colours)) {
    const expected = ranking.join(' ');
    for (const play of simulations) {
      let asked = 0;
      const lines = play((prompt) => {
        asked++;
        assert.ok(asked <= 14);
        const [left, right] = prompt.split(' ? ');
        const first = ranking.indexOf(left);
        const second = ranking.indexOf(right);
        assert.ok(first >= 0 && second >= 0 && first !== second);
        return first < second ? '<' : '>';
      });
      assert.equal(lines.at(-1), expected);
    }
    count++;
  }
  assert.equal(count, 5040);
});
