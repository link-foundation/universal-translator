import { describe, expect, it } from 'test-anywhere';
import screen from '../../examples/rosetta/6803.json' with { type: 'json' };
import cursor from '../../examples/rosetta/7396.json' with { type: 'json' };
import ascii from '../../examples/rosetta/12043.json' with { type: 'json' };

describe('pinned terminal programs', () => {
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
