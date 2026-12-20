import { describe, expect, it } from 'test-anywhere';
import cuboid from '../../examples/rosetta/6439.json' with { type: 'json' };
import sphere from '../../examples/rosetta/6812.json' with { type: 'json' };
import torus from '../../examples/rosetta/21840.json' with { type: 'json' };
import screen from '../../examples/rosetta/6803.json' with { type: 'json' };
import cursor from '../../examples/rosetta/7396.json' with { type: 'json' };
import ascii from '../../examples/rosetta/12043.json' with { type: 'json' };
import diamond from '../../examples/rosetta/21846.json' with { type: 'json' };
import tower from '../../examples/rosetta/22292.json' with { type: 'json' };

describe('pinned terminal programs', () => {
  it('projects the seven visible vertices of a 2 by 3 by 4 cuboid', () => {
    const corners = cuboid.runs[0].stdout
      .split('\n')
      .flatMap((row, y) =>
        [...row.matchAll(/\+/gu)].map(({ index }) => [index, y])
      );
    expect(corners).toEqual([
      [4, 0],
      [20, 0],
      [0, 2],
      [16, 2],
      [20, 6],
      [0, 8],
      [16, 8],
    ]);
  });

  it('projects a shaded disc and an annulus with the specified radii', () => {
    for (const [shape, inner, outer] of [
      [sphere, 0, 8],
      [torus, 4, 10],
    ]) {
      const rows = shape.runs[0].stdout.trimEnd().split('\n');
      expect(rows.length).toBe(2 * outer + 1);
      expect(shape.runs[0].stdout).toContain('#');
      expect(shape.runs[0].stdout).toContain('.');
      for (let y = -outer; y <= outer; y++) {
        const row = rows[y + outer].padEnd(4 * outer + 1);
        const mask = Array.from({ length: 4 * outer + 1 }, (_, x) => {
          const squared = (x / 2 - outer) ** 2 + y ** 2;
          return squared >= inner ** 2 && squared <= outer ** 2 ? '*' : ' ';
        });
        expect(row.replace(/[^ ]/gu, '*')).toBe(mask.join(''));
      }
    }
  });

  it('draws a shaded inverted pyramid and a stepped tower centered on column 13', () => {
    const pyramid = diamond.runs[0].stdout.trimEnd().split('\n');
    const building = tower.runs[0].stdout.trimEnd().split('\n');
    for (const row of [...pyramid, ...building]) {
      expect(row.length + row.length - row.trimStart().length).toBe(25);
    }
    expect(pyramid.length).toBe(17);
    expect(pyramid[4].trim()).toBe(`*${'.'.repeat(23)}*`);
    expect(pyramid.slice(5).map((row) => row.trim().length)).toEqual(
      Array.from({ length: 12 }, (_, i) => 23 - 2 * i)
    );
    expect(pyramid[12].trim()).toBe('++++|####');
    expect(building.length).toBe(22);
    expect(building[0].trim()).toBe('|');
    expect(building[4].trim()).toBe('[I]');
    expect(building[10].trim().length).toBe(13);
    expect(building[21].slice(11, 14)).toBe('[ ]');
  });

  it('clears and writes only on the alternate screen', () => {
    const [normal, alternate] = screen.runs[0].stdout.split('\x1b[?1049h');
    expect(normal).toBe('');
    expect(alternate.split('\x1b[?1049l')).toEqual([
      '\x1b[2J\x1b[Htemporary',
      '\x1b[H\n',
    ]);
  });

  it('moves in four directions and reaches both line ends and screen corners without printing', () => {
    const commands = cursor.runs[0].stdout.split('\x1b[');
    expect(commands).toEqual([
      '',
      '2;2H',
      'D',
      'C',
      'A',
      'B',
      '1G',
      '9999G',
      'H',
      '9999;9999H',
      'H\n',
    ]);
  });

  it('shows every ASCII value from space through delete exactly once', () => {
    const rows = ascii.runs[0].stdout.trimEnd().split('\n');
    expect(rows.length).toBe(48);
    const entries = new Map();
    for (const row of rows) {
      for (const cell of [row.slice(0, 27), row.slice(27)]) {
        const code = Number(cell.slice(0, 3));
        entries.set(code, cell.slice(5).trim());
      }
    }
    expect(new Set(entries.values()).size).toBe(96);
    for (let code = 32; code <= 127; code++) {
      const glyph = String.fromCharCode(code);
      if (/[A-Za-z0-9]/u.test(glyph)) {
        expect(entries.get(code)).toBe(glyph);
      } else {
        expect(entries.get(code)).toMatch(/^[A-Z -]+$/u);
      }
    }
    expect(entries.get(32)).toBe('SPACE');
    expect(entries.get(92)).toBe('REVERSE SOLIDUS');
    expect(entries.get(127)).toBe('DELETE');
  });
});
