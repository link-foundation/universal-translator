import { describe, expect, it } from 'test-anywhere';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  symlinkSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  checkPrograms,
  stagePrograms,
} from '../../scripts/check-rattle-language.mjs';
import { checkLanguageProofs } from '../../scripts/rattle-language-proofs.mjs';
import { callTable } from '../../scripts/rattle-call-table.mjs';
import { translateRattleProject } from '../../scripts/translate-rattle-project.mjs';
import {
  checkRattleProject,
  libraryHash,
} from '../../scripts/rattle-project.mjs';

function fixture(test) {
  const root = mkdtempSync(join(tmpdir(), 'rattle-check-'));
  const file = (path, text = '') => {
    const name = join(root, path);
    mkdirSync(dirname(name), { recursive: true });
    writeFileSync(name, text);
    return name;
  };
  const steps = {};
  const run = (step, args) => {
    steps[step] = args;
    expect(args.includes('--unproved')).toBe(false);
    writeFileSync(args[args.indexOf('--output') + 1], step);
  };
  try {
    file('antt/BUILD.bazel');
    file(
      'bazel/BUILD.bazel',
      '{"//logic/std": "std", "//logic/generated": "RattleGenerated"}'
    );
    file('logic/std/src/Lib.antt', 'lib');
    file('logic/generated/src/Lib.antt');
    file('proofs/Lib.antt');
    file('proofs/Impls.antt');
    file('proofs/Invariants.antt');
    file('lemmas/A.antt');
    file('specs/Lib.antt');
    const check = (verify, compiler = run) =>
      checkRattleProject(
        root,
        'fixture',
        verify,
        compiler,
        join(root, 'library')
      );
    test({ root, file, run, steps, check });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

describe('Rattle project translation', () => {
  it('translates every module and keeps proof paths and contents', () => {
    fixture(({ root, file }) => {
      file('crate/src/lib.rt', '#![total]\nmod nested;\n');
      const routine = 'pub fn value(x: i64) -> i64 { x }';
      file('crate/src/nested.rt', routine);
      file('crate/src/nested/ported.rs', routine);
      const proof = 'original proof\r\n';
      file('crate/proofs/Nested/Value.antt', proof);
      file('crate/BUILD.bazel', 'build');
      file('crate/target/cache');
      const output = join(root, 'output');
      translateRattleProject(join(root, 'crate'), output);
      const read = (path) => readFileSync(join(output, path), 'utf8');
      expect(read('src/lib.rt')).toContain('mod nested;');
      expect(read('src/nested.rt')).toContain('{\n    x\n}');
      expect(read('src/nested/ported.rs')).toContain('{\n    x\n}');
      expect(read('proofs/Nested/Value.antt')).toBe(proof);
      expect(read('BUILD.bazel')).toBe('build');
      expect(existsSync(join(output, 'target'))).toBe(false);
    });
  });

  it('reports a broken nested module and removes partial output only', () => {
    fixture(({ root, file }) => {
      const input = join(root, 'crate');
      const output = join(root, 'output');
      const translate = () => translateRattleProject(input, output);
      file('crate/src/lib.rt', 'mod nested;');
      const invalid = file('crate/src/nested.rt', 'pub fn wrong( {');
      expect(translate).toThrow(join('src', 'nested.rt'));
      expect(existsSync(output)).toBe(false);
      expect(existsSync(invalid)).toBe(true);
      const existing = file('output/keep');
      expect(translate).toThrow();
      expect(existsSync(existing)).toBe(true);
      expect(() => translateRattleProject(input, join(input, 'out'))).toThrow(
        'outside'
      );
      file('crate/src/main.rt');
      expect(translate).toThrow('exactly one');
    });
  });
});

it('allows only matching library vendor links when explicitly translating a library', () => {
  fixture(({ root, file }) => {
    const library = join(root, 'library', 'core');
    file('library/core/src/lib.rt', 'mod math;');
    const vendor = file(
      'library/third_party/rust/core/src/math.rt',
      'pub fn n()->usize { 1 }'
    );
    symlinkSync(vendor, join(library, 'src/math.rt'));
    expect(() =>
      translateRattleProject(library, join(root, 'ordinary'))
    ).toThrow('regular');
    const output = join(root, 'translated');
    translateRattleProject(library, output, { library: true });
    expect(readFileSync(join(output, 'src/math.rt'), 'utf8')).toContain(
      'pub fn n() -> usize'
    );
    symlinkSync(vendor, join(library, 'src/other.rt'));
    expect(() =>
      translateRattleProject(library, join(root, 'other'), { library: true })
    ).toThrow('Unexpected Rattle library link');
  });
});

describe('Rust-dialect crate roots', () => {
  it('translates a flat binary and sibling modules without pulling in other projects', () => {
    fixture(({ root, file, run, steps }) => {
      file('flat/main.rs', 'mod count; fn main() { count::value(); }');
      file('flat/count.rt', 'pub fn value() -> u8 { 3 }');
      file('flat/other/src/main.rs', 'fn invalid(');
      file('flat/output.txt', 'expected');
      const output = join(root, 'output');
      const source = join(root, 'flat');
      translateRattleProject(source, output);
      expect(readFileSync(join(output, 'count.rt'), 'utf8')).toContain(
        '{\n    3\n}'
      );
      expect(existsSync(join(output, 'other'))).toBe(false);
      expect(existsSync(join(output, 'output.txt'))).toBe(false);
      checkRattleProject(output, 'flat', false, run);
      expect(steps.mir.at(-1)).toBe(join(output, 'main.rs'));
      file('flat/src/lib.rt');
      expect(() => translateRattleProject(source, join(root, 'new'))).toThrow(
        'exactly one'
      );
    });
  });

  for (const entry of ['main.rs', 'lib.rs']) {
    it(`translates and checks a Rust-dialect root with a native module in ${entry}`, () => {
      fixture(({ root, file, run, steps }) => {
        file(`crate/src/${entry}`, 'mod native;\nfn main() { native::run(); }');
        file('crate/src/native.rt', 'pub fn run() -> u32 { 1 }');
        const source = join(root, 'crate');
        const output = join(root, 'output');
        translateRattleProject(source, output);
        expect(readFileSync(join(output, 'src/native.rt'), 'utf8')).toContain(
          '{\n    1\n}'
        );
        checkRattleProject(output, 'mixed', false, run);
        for (const stage of ['interface', 'mir']) {
          expect(steps[stage].at(-1)).toBe(join(output, 'src', entry));
        }
        file('crate/src/lib.rt');
        expect(() => checkRattleProject(source, 'mixed', false, run)).toThrow(
          'exactly one'
        );
        expect(() =>
          translateRattleProject(source, join(root, 'another'))
        ).toThrow('exactly one');
      });
    });
  }
});

describe('native Rattle project checks', () => {
  it('applies the same crate settings to interface and MIR', () => {
    fixture(({ root, file, run, steps }) => {
      file('src/main.rs');
      checkRattleProject(root, 'app', false, run, undefined, {
        settings: {
          edition: '2021',
          features: ['loud', 'quiet'],
          debugAssertions: false,
        },
      });
      for (const step of ['interface', 'mir']) {
        expect(steps[step].join(' ')).toContain(
          '--edition app/2021 --feature app/loud --feature app/quiet --no-debug-assertions app'
        );
      }
    });
  });

  it('reads dependencies in both compiler stages and requires contracts for verification', () => {
    fixture(({ root, file, run, steps }) => {
      const src = file('src/main.rt');
      const deps = [file('core.interface'), file('helpers.interface')];
      const check = (verify) =>
        checkRattleProject(root, 'app', verify, run, undefined, deps);
      check(false);
      for (const stage of ['interface', 'mir']) {
        expect(steps[stage].slice(-5)).toEqual([
          '--interface',
          deps[0],
          '--interface',
          deps[1],
          src,
        ]);
      }
      expect(() => check(true)).toThrow('dependency contracts');
    });
  });
  it('provides constant evaluation layouts to interface and MIR checks', () => {
    fixture(({ root, file, run, steps }) => {
      const source = file('src/main.rt');
      const interfaces = [file('std.rti')];
      const layouts = [file('std.rtc'), file('access.rtc')];
      const check = (verify, deps) =>
        checkRattleProject(root, 'app', verify, run, undefined, {
          interfaces: deps,
          layouts,
        });
      check(false, interfaces);
      for (const stage of ['interface', 'mir']) {
        expect(steps[stage].slice(-7)).toEqual([
          '--interface',
          interfaces[0],
          '--codegen-interface',
          layouts[0],
          '--codegen-interface',
          layouts[1],
          source,
        ]);
      }
      expect(() => check(true, [])).toThrow('dependency contracts');
    });
  });
  it('checks exactly one root and requires compiler output', () => {
    fixture(({ check, file, steps }) => {
      expect(() => check(false)).toThrow('exactly one');
      file('src/lib.rt');
      expect(() => check(false, () => {})).toThrow('no interface');
      check(false);
      expect(Object.keys(steps)).toEqual(['interface', 'mir']);
      file('src/main.rt');
      expect(() => check(true)).toThrow('exactly one');
    });
  });
  it('checks library contracts, proofs and invariants in their own namespaces', () => {
    fixture(({ check, root, file, steps }) => {
      file('src/lib.rt');
      check(true);
      expect(Object.keys(steps)).toEqual([
        'interface',
        'mir',
        'logic',
        'contracts',
        'theorem',
        'typing',
      ]);
      expect(steps.contracts).toContain(
        `../proofs/Impls.antt=${join(root, 'proofs/Impls.antt')}`
      );
      expect(steps.contracts).toContain(
        `Lemmas/A.antt=${join(root, 'lemmas/A.antt')}`
      );
      expect(steps.theorem).toContain(
        `Invariants.antt=${join(root, 'proofs/Invariants.antt')}`
      );
      expect(steps.theorem).toContain('--contracts');
      expect(existsSync(steps.typing.at(-1))).toBe(false);
    });
  });
});

describe('independent Rattle proofs', () => {
  it('rejects binaries and unchecked projects as sibling proofs', () => {
    fixture(({ root, file, run }) => {
      file('src/main.rt');
      file('other/src/main.rt');
      file('helper/src/lib.rt');
      const check = (lib, verify) =>
        checkRattleProject(root, 'app', verify, run, undefined, {
          libraries: [join(root, lib)],
        });
      expect(() => check('other', true)).toThrow('--verify-library');
      expect(() => check('helper', false)).toThrow('--verify-library');
      for (const [name, verify] of [
        ['helper', true],
        ['other', false],
      ]) {
        expect(() =>
          checkRattleProject(root, 'app', verify, run, undefined, {
            binaries: [{ path: join(root, name) }],
          })
        ).toThrow('--verify-binary');
      }
    });
  });

  it('checks sibling binaries and libraries against one provider without importing each other', () => {
    fixture(({ root, file, run }) => {
      file('src/main.rt');
      file('unit/src/main.rt');
      file('never/src/main.rt');
      for (const lib of ['library/core', 'lists', 'limits']) {
        file(`${lib}/src/lib.rt`);
      }
      const output = join(root, 'program');
      const unit = join(root, 'unit.bin');
      const calls = [];
      const verify = (reject) =>
        checkRattleProject(
          root,
          'program',
          true,
          (step, args) => {
            const name = args[args.indexOf('--crate-name') + 1];
            calls.push(`${name}/${step}`);
            if (args.includes('--codegen-output')) {
              writeFileSync(
                args[args.indexOf('--codegen-output') + 1],
                'layout'
              );
            }
            if (name === reject && ['typing', 'verdict'].includes(step)) {
              throw new Error('rejected sibling');
            }
            if (name !== 'core') {
              expect(
                args.some(
                  (a) =>
                    /\/(lists|limits)\.(contracts|typing|rti)$/u.test(a) &&
                    !a.includes(`/${name}.`)
                )
              ).toBe(false);
            }
            if (step === 'verdict') {
              expect(args.some((a) => a.endsWith('/core.theorem'))).toBe(true);
              expect(
                args.filter((arg) => arg.endsWith('.theorem')).length
              ).toBe(2);
              expect(args.includes('--mir')).toBe(name === 'never');
            }
            run(step, args);
          },
          join(root, 'library'),
          {
            crates: [join(root, 'library/core')],
            libraries: [join(root, 'lists'), join(root, 'limits')],
            binaries: [
              { path: join(root, 'unit'), executable: unit },
              { path: join(root, 'never') },
            ],
            executable: output,
          }
        );
      expect(() => verify('limits')).toThrow('rejected sibling');
      expect(() => verify('never')).toThrow('rejected sibling');
      expect(existsSync(output)).toBe(false);
      expect(existsSync(unit)).toBe(false);
      calls.length = 0;
      verify();
      expect(calls.filter((call) => call.endsWith('/typing'))).toEqual([
        'core/typing',
        'lists/typing',
        'limits/typing',
      ]);
      expect(calls.filter((call) => call.endsWith('/logic'))).toEqual([
        'core/logic',
      ]);
      expect(readFileSync(output, 'utf8')).toBe('verdict');
      expect(readFileSync(unit, 'utf8')).toBe('verdict');
      expect(calls.filter((call) => call.endsWith('/verdict'))).toEqual([
        'unit/verdict',
        'never/verdict',
        'program/verdict',
      ]);
    });
  });
});

describe('ordered Rattle source dependencies', () => {
  it('proves the pinned core dependency before checking an Fn user', () => {
    fixture(({ root, file, run, steps }) => {
      file('src/lib.rt');
      file('library/core/src/lib.rt');
      file('library/core/proofs/Impls.antt');
      file('local/core/src/lib.rt');
      const check = (folder) => {
        const provider = {};
        checkRattleProject(
          root,
          'lists',
          true,
          (step, args) => {
            if (args.includes('--codegen-output')) {
              writeFileSync(
                args[args.indexOf('--codegen-output') + 1],
                'layout'
              );
            }
            if (args[args.indexOf('--crate-name') + 1] === 'core') {
              provider[step] = args;
            }
            run(step, args);
          },
          join(root, 'library'),
          { crates: [join(root, folder, 'core')] }
        );
        return provider;
      };
      expect(check('local').interface).not.toContain('--library-crates');
      const core = check('library');
      for (const step of [
        'interface',
        'mir',
        'contracts',
        'theorem',
        'typing',
      ]) {
        expect(core[step]).toContain('--library-crates');
      }
      expect(core.theorem).toContain('--sliced');
      expect(core.theorem).toContain('slice-disjoint-unproved');
      expect(core.typing).toContain('--sliced');
      expect(steps.theorem).not.toContain('--unproved-module');
      expect(steps.contracts).toContain('--library-crates');
      expect(steps.typing).toContain(
        core.contracts[core.contracts.indexOf('--output') + 1]
      );
    });
  });

  for (const binary of [false, true]) {
    it(`checks source dependencies before the ${binary ? 'verdict' : 'library proof'}`, () => {
      fixture(({ root, file, run, steps }) => {
        file(binary ? 'src/main.rt' : 'src/lib.rt');
        file('base/src/lib.rt');
        file('middle/lib.rs');
        const crates = ['base', 'middle'].map((name) => join(root, name));
        const outputs = new Map();
        const checked = [];
        const verify = (compiler) =>
          checkRattleProject(
            root,
            'app',
            true,
            compiler,
            join(root, 'library'),
            { crates }
          );
        verify((step, args) => {
          const name = args[args.indexOf('--crate-name') + 1];
          checked.push(`${name}/${step}`);
          if (args.includes('--codegen-output')) {
            const layout = args[args.indexOf('--codegen-output') + 1];
            expect(layout.endsWith(`/${name}.rtc`)).toBe(true);
            expect(
              args[args.indexOf('--output') + 1].endsWith(`/${name}.rti`)
            ).toBe(true);
            writeFileSync(layout, 'layout');
            outputs.set(`${name}/layout`, layout);
          }
          run(step, args);
          outputs.set(`${name}/${step}`, args[args.indexOf('--output') + 1]);
          if (name === 'middle' && step === 'theorem') {
            expect(args).toContain(outputs.get('base/contracts'));
          }
        });
        expect(checked.filter((step) => step.endsWith('/logic')).length).toBe(
          1
        );
        expect(checked.indexOf('base/typing')).toBeGreaterThan(0);
        expect(checked.indexOf('middle/interface')).toBeGreaterThan(
          checked.indexOf('base/typing')
        );
        expect(checked.indexOf('app/interface')).toBeGreaterThan(
          checked.indexOf('middle/typing')
        );
        for (const name of ['base', 'middle']) {
          for (const step of ['interface', 'mir', 'theorem']) {
            expect(steps[step]).toContain(outputs.get(`${name}/interface`));
            expect(steps[step]).toContain(outputs.get(`${name}/layout`));
          }
          expect(steps.theorem).toContain(outputs.get(`${name}/contracts`));
          if (binary) {
            expect(steps.verdict).toContain(outputs.get(`${name}/typing`));
          } else {
            expect(steps.contracts).toContain(outputs.get(`${name}/contracts`));
            expect(steps.typing).toContain(outputs.get(`${name}/contracts`));
          }
        }
        for (const path of outputs.values()) {
          expect(existsSync(path)).toBe(false);
        }
        expect(() =>
          verify((step, args) => {
            if (step === 'typing') {
              throw new Error('invalid dependency proof');
            }
            if (args.includes('--codegen-output')) {
              writeFileSync(
                args[args.indexOf('--codegen-output') + 1],
                'layout'
              );
            }
            run(step, args);
          })
        ).toThrow('invalid dependency proof');
        expect(steps.interface).toContain('base');
      });
    });
  }

  it('rejects a missing dependency layout, a binary provider and duplicate crate names', () => {
    fixture(({ root, file, run }) => {
      file('src/lib.rt');
      file('program/src/main.rs');
      file('library/lib.rt');
      const check = (...names) =>
        checkRattleProject(root, 'app', false, run, undefined, {
          crates: names.map((name) => join(root, name)),
        });
      expect(() => check('library')).toThrow('dependency layout');
      expect(() => check('program')).toThrow('must be a library');
      expect(() => check('library', 'library')).toThrow('distinct');
      expect(() => check('app')).toThrow('distinct');
    });
  });
});

describe('Rattle verdict and logic dependencies', () => {
  it('exports only a successful executable verdict and preserves existing files', () => {
    fixture(({ root, file, run, steps }) => {
      const output = join(root, 'app');
      const verify = (compiler = run, prove = true) =>
        checkRattleProject(
          root,
          'app',
          prove,
          compiler,
          join(root, 'library'),
          {
            executable: output,
          }
        );
      const lib = file('src/lib.rt');
      expect(() => verify()).toThrow('verified binary');
      rmSync(lib);
      file('src/main.rt');
      expect(() => verify(run, false)).toThrow('verified binary');
      expect(() =>
        verify((step, args) => {
          run(step, args);
          if (step === 'verdict') {
            throw new Error('bad theorem');
          }
        })
      ).toThrow('bad theorem');
      expect(existsSync(output)).toBe(false);
      verify();
      expect(steps.verdict).not.toContain('--mir');
      expect(readFileSync(output, 'utf8')).toBe('verdict');
      writeFileSync(output, 'previous');
      expect(() => verify()).toThrow('EEXIST');
      expect(readFileSync(output, 'utf8')).toBe('previous');
    });
  });

  it('propagates a rejected binary verdict and removes temporary outputs', () => {
    fixture(({ check, run, file, steps }) => {
      file('src/main.rt');
      expect(() =>
        check(true, (step, args) => {
          run(step, args);
          if (step === 'verdict') {
            throw new Error('invalid proof');
          }
        })
      ).toThrow('invalid proof');
      expect(steps.theorem).toContain('--spec');
      expect(steps.verdict).toContain('--mir');
      expect(existsSync(steps.verdict.at(-1))).toBe(false);
    });
  });
  it('hashes byte lengths and sorted NUL-delimited modules', () => {
    fixture(({ file, root }) => {
      file('logic/std/src/A.antt', 'λ');
      const expected = createHash('sha256')
        .update(Buffer.from([7, 0, 0, 0, 0, 0, 0, 0]))
        .update('λ\0lib\0')
        .digest('hex');
      expect(libraryHash('std', join(root, 'logic/std/src'))).toBe(
        `std ${expected} A.antt Lib.antt`
      );
    });
  });
  it('checks model digests before rewriting AnTT references', () => {
    fixture(({ file, root }) => {
      const text = 'from X86.Foo use bar';
      const path = 'x86/antt/X86/Base/Foo.antt';
      file(
        'rattle/logic/linux/table/model.lock',
        `${createHash('sha256').update(text).digest('hex')}  ${path}\n`
      );
      const model = file(`x86-model/${path}`, text);
      const table = () => callTable(join(root, 'rattle'), root);
      expect(readFileSync(join(table(), 'Base/Foo.antt'), 'utf8')).toBe(
        'from RattleCallTable.Foo use bar'
      );
      writeFileSync(model, 'changed');
      expect(table).toThrow('digest mismatch');
    });
  });
});

const programRules = [
  { package: 'library/core', name: 'core', uses_core: false },
  { package: 'tests/language/probe', name: 'levels', root: 'levels.rs' },
  {
    package: 'tests/language/probe',
    name: 'probe',
    binary: true,
    deps: [':levels'],
    output: 'expected.stdout',
    status: 7,
    const_eval: true,
    crate_env: { GREETING: 'a "b" = c' },
  },
];
function exercisePrograms(
  { file, root },
  verdict,
  stdout,
  native = {},
  options = {}
) {
  file('library/core/src/lib.rt', 'pub fn zero() -> u8 { 0 }');
  file('tests/language/probe/levels.rs', 'pub fn value() -> u8 { 7 }');
  file(
    'tests/language/probe/src/main.rt',
    'fn main() -> u8 { levels::value() }'
  );
  file('tests/language/probe/expected.stdout', 'hello\n');
  const steps = [];
  const compile = (step, args, stream) => {
    steps.push([step, args]);
    if (step === 'interpret') {
      expect(stream).toBe('pipe');
      writeFileSync(args[args.indexOf('--output') + 1], verdict);
      return Buffer.from(stdout);
    }
  };
  const inputs = programRules.map((rule) =>
    rule.binary ? { ...rule, ...options } : rule
  );
  checkPrograms(root, join(root, 'work'), inputs, compile, {
    run: () => ({ status: 7, stdout: Buffer.from('hello\n'), ...native }),
  });
  return steps;
}

describe('Rattle first programs', () => {
  it('checks a first program panic against its prior stdout and the correct signal', () => {
    for (const signal of ['SIGILL', 'SIGTRAP']) {
      fixture((temp) => {
        const run = () =>
          exercisePrograms(
            temp,
            'aborted at panic',
            'hello\n',
            { signal, status: null },
            { status: 132 }
          );
        if (signal === 'SIGILL') {
          expect(run().at(-1)[0]).toBe('build');
        } else {
          expect(run).toThrow(/Failed Rattle programs/u);
        }
      });
    }
    fixture((temp) =>
      expect(() =>
        exercisePrograms(
          temp,
          'aborted',
          'hello\n',
          { signal: 'SIGILL', status: null, stdout: Buffer.from('') },
          { status: 132 }
        )
      ).toThrow(/Failed Rattle programs/u)
    );
  });
  it('follows only the pinned vendor path for the generic search tree', () => {
    fixture(({ file, root }) => {
      const name = 'generic_search_tree';
      const dir = `tests/first_programs/${name}`;
      const path = `${dir}/src/main.rt`;
      const vendor = file(
        `third_party/comprehensive-rust/${path}`,
        'fn main() {}'
      );
      const link = file(path);
      const rule = { package: dir, name, binary: true, uses_core: false };
      const stage = (target, output) => {
        rmSync(link);
        symlinkSync(target, link);
        const work = join(root, output);
        stagePrograms(root, work, [rule], {
          translate: (input) => `// translated\n${input}`,
        });
        return readFileSync(join(work, path), 'utf8');
      };
      expect(stage(vendor, 'valid')).toBe('// translated\nfn main() {}');
      expect(() => stage(file('other.rt'), 'invalid')).toThrow(
        /generic_search_tree/u
      );
    });
  });
});

describe('Rattle language programs', () => {
  it('translates standard library modules with the selected engine and retains proof inputs', () => {
    fixture(({ file, root }) => {
      const library = 'library/core';
      const main = file(`${library}/src/lib.rt`, 'mod numbers;');
      file(`${library}/src/numbers.rt`, 'pub fn zero() -> u8 { 0 }');
      file(`${library}/proofs/Lib.antt`, 'proof input');
      const work = join(root, 'work');
      const { sources } = stagePrograms(root, work, [programRules[0]], {
        translate: (input, from, to) => `// ${from} to ${to}\n${input}`,
      });
      const output = join(work, library, 'src/lib.rt');
      expect(sources.get(library)).toBe(output);
      expect(readFileSync(output, 'utf8')).toBe(
        '// rattle to rattle\nmod numbers;'
      );
      expect(readFileSync(join(work, library, 'src/numbers.rt'), 'utf8')).toBe(
        '// rattle to rattle\npub fn zero() -> u8 { 0 }'
      );
      expect(readFileSync(join(work, library, 'proofs/Lib.antt'), 'utf8')).toBe(
        'proof input'
      );
      expect(readFileSync(main, 'utf8')).toBe('mod numbers;');
    });
  });

  it('runs translated MIR with direct layouts and a transitive provider only once', () => {
    fixture((temp) => {
      const steps = exercisePrograms(temp, 'returned 7\n', 'hello\n');
      const core = join(temp.root, 'work/library/core/src/lib.rt');
      expect(steps[0][1].at(-1)).toBe(core);
      expect(steps[1][1].at(-1)).toBe(core);
      expect(steps.map(([step]) => step)).toEqual([
        'interface',
        'mir',
        'interface',
        'mir',
        'mir',
        'interpret',
        'build',
      ]);
      // Interface emission exports layouts even if MIR does not evaluate
      // constants from a provider. Only the final probe requests both.
      expect(steps[2][1]).toContain('--codegen-interface');
      expect(steps[2][1].filter((arg) => arg.endsWith('.rtc')).length).toBe(2);
      expect(steps[3][1].includes('--codegen-interface')).toBe(false);
      const args = steps[4][1];
      expect(args.at(-1)).toBe(
        join(temp.root, 'work/tests/language/probe/src/main.rt')
      );
      expect(args).toContain('probe/GREETING=a "b" = c');
      expect(args.filter((arg) => arg.endsWith('.rtc')).length).toBe(2);
      expect(
        steps[5][1]
          .filter((arg) => arg.endsWith('.rtm'))
          .map((arg) => arg.split('/').at(-1))
      ).toEqual(['core.rtm', 'levels.rtm', 'probe.rtm']);
      const build = steps[6][1];
      expect(build).toContain(`core=${core}`);
      expect(build[build.indexOf('--library-crates') + 1]).toBe('core');
      expect(build).toContain('probe/GREETING=a "b" = c');
      expect(build.at(-1)).toMatch(/^probe=.*main\.rt,core,levels$/u);
      expect(build.at(-2)).toMatch(/^levels=.*levels\.rs,core$/u);
    });
  });
  it('checks expected overflow in MIR and the native process', () => {
    fixture((temp) => {
      exercisePrograms(
        temp,
        'aborted',
        'hello\n',
        { signal: 'SIGTRAP', status: null },
        { status: 133 }
      );
    });
  });
  it('still builds programs with interpretation disabled upstream', () => {
    fixture((temp) => {
      const steps = exercisePrograms(temp, '', '', {}, { interpret: false });
      expect(steps.map(([step]) => step)).toEqual([
        'interface',
        'mir',
        'interface',
        'mir',
        'build',
      ]);
    });
  });
  it('runs the baseline and both requested O3 builds without a proof', () => {
    fixture((temp) => {
      const steps = exercisePrograms(
        temp,
        'returned 7',
        'hello\n',
        {},
        {
          proved: false,
          optimize_too: true,
        }
      );
      const builds = steps.filter(([step]) => step === 'build');
      expect(builds.length).toBe(4);
      for (const [, args] of builds) {
        expect(args).toContain('--unproved');
      }
      expect(builds[1][1]).toContain('--baseline');
      for (const [, args] of builds.slice(2)) {
        expect(args).toContain('-O3');
        expect(args).toContain('--no-fallback');
      }
      expect(builds[2][1]).toContain('--whole-program');
      expect(builds[3][1].includes('--whole-program')).toBe(false);
    });
  });
  for (const native of [
    { status: 6 },
    { stdout: Buffer.from('hello') },
    { signal: 'SIGTRAP', status: null },
  ]) {
    it(`rejects an incorrect executable result even if MIR matches (${Object.keys(native)[0]})`, () => {
      fixture((temp) =>
        expect(() =>
          exercisePrograms(temp, 'returned 7', 'hello\n', native)
        ).toThrow(/Failed Rattle programs/u)
      );
    });
  }
  for (const [verdict, output] of [
    ['returned 6', 'hello\n'],
    ['returned 7', 'hello'],
    ['aborted', 'hello\n'],
  ]) {
    it(`rejects an incorrect Rattle outcome or stdout for ${verdict} and ${output.length} bytes`, () => {
      fixture((temp) =>
        expect(() => exercisePrograms(temp, verdict, output)).toThrow(
          /Failed Rattle programs/u
        )
      );
    });
  }
});

function exerciseProofs(
  { file, root },
  { fail, status = 7, stdout = 'seen\n', inputs = proofRules } = {}
) {
  const steps = new Map();
  const executed = [];
  file('library/core/src/lib.rt', 'pub fn zero() -> u8 { 0 }');
  file('library/core/proofs/Lib.antt', 'core proof');
  const dir = 'tests/language/packages';
  file(`${dir}/base.rt`, 'pub fn value() -> u8 { 7 }');
  file(`${dir}/middle.rt`, 'pub fn value() -> u8 { base::value() }');
  file(`${dir}/main.rs`, 'fn main() -> u8 { middle::value() }');
  file(`${dir}/proofs/Lib.antt`, 'original proof');
  file(`${dir}/result.txt`, 'seen\n');
  checkLanguageProofs(root, join(root, 'stage'), inputs, {
    invoke(step, args) {
      const path = args[args.indexOf('--output') + 1];
      const mode = step === 'verdict' ? path.split('.verdict')[1] : '';
      const key = `${args[args.indexOf('--crate-name') + 1]}/${step}${mode}`;
      expect(steps.has(key)).toBe(false);
      steps.set(key, args);
      if (key === fail) {
        throw new Error('Proof failed');
      }
      for (const flag of ['--output', '--codegen-output', '--export-output']) {
        if (args.includes(flag)) {
          writeFileSync(args[args.indexOf(flag) + 1], step);
        }
      }
    },
    run(path) {
      executed.push(path);
      return { status, stdout: Buffer.from(stdout) };
    },
  });
  return { steps, executed };
}

const proofRules = [
  {
    package: 'library/core',
    name: 'core',
    uses_core: false,
    sliced: true,
    needs_type_depth: 0,
    unproved: ['raw'],
  },
  { package: 'tests/language/packages', name: 'base', root: 'base.rt' },
  {
    package: 'tests/language/packages',
    name: 'middle',
    root: 'middle.rt',
    deps: [':base'],
  },
  {
    package: 'tests/language/packages',
    name: 'app',
    binary: true,
    root: 'main.rs',
    deps: [':middle'],
    status: 7,
    output: 'result.txt',
    crate_env: { A: 'b' },
  },
  {
    package: 'tests/language/ignored',
    name: 'ignored',
    binary: true,
    proved: false,
  },
];

describe('Rattle language proofs', () => {
  it('proves every eligible target once and executes only the linked verdict', () => {
    fixture((temp) => {
      const { steps, executed } = exerciseProofs(temp);
      const core = join(temp.root, 'stage/library/core');
      for (const step of ['bodies', 'interface', 'contracts', 'theorem']) {
        expect(steps.get(`core/${step}`).at(-1)).toBe(join(core, 'src/lib.rt'));
      }
      expect(steps.get('core/theorem')).toContain(
        `Lib.antt=${join(core, 'proofs/Lib.antt')}`
      );
      expect(steps.get('app/verdict')).toContain('--no-fallback');
      expect(steps.size).toBe(20);
      const baseline = steps.get('app/verdict.baseline');
      expect(baseline).toContain('--baseline');
      expect(baseline.includes('--bodies')).toBe(false);
      expect(baseline.includes('--no-fallback')).toBe(false);
      expect(baseline.slice(-4)).toEqual(steps.get('app/verdict').slice(-4));
      expect(steps.get('core/contracts')).toContain('--max-type-depth');
      expect(steps.get('core/contracts')).toContain('0');
      expect(steps.get('core/theorem')).toContain('raw');
      expect(steps.get('core/typing')).toContain('--sliced');
      const theorem = steps.get('app/theorem');
      expect(theorem).toContain('app/A=b');
      expect(theorem.at(-1)).toBe(
        join(temp.root, 'stage/tests/language/packages/main.rs')
      );
      expect(theorem).toContain(
        `Lib.antt=${join(temp.root, 'tests/language/packages/proofs/Lib.antt')}`
      );
      const files = (key, suffix) =>
        steps
          .get(key)
          .filter((a) => a.endsWith(suffix))
          .map((a) => a.split('/').at(-1));
      expect(files('app/theorem', '.contracts')).toEqual([
        'core.contracts',
        'middle.contracts',
      ]);
      expect(files('middle/typing', '.contracts')).toEqual([
        'core.contracts',
        'base.contracts',
      ]);
      expect(files('app/bodies', '.rtc')).toEqual(['core.rtc', 'middle.rtc']);
      expect(files('app/verdict', '.rtb')).toEqual([
        'core.rtb',
        'base.rtb',
        'middle.rtb',
        'app.rtb',
      ]);
      expect(
        steps
          .get('app/verdict')
          .slice(-4)
          .map((a) => a.split('/').at(-1))
      ).toEqual([
        'core.theorem',
        'base.typing',
        'middle.typing',
        'app.theorem',
      ]);
      expect(executed).toEqual([
        join(temp.root, 'stage/objects/tests/language/packages/app.verdict'),
        join(
          temp.root,
          'stage/objects/tests/language/packages/app.verdict.baseline'
        ),
      ]);
    });
  });

  it('reuses the theorem graph for both optimized verdicts and runs each result', () => {
    fixture((temp) => {
      const inputs = proofRules.map((rule) =>
        rule.binary ? { ...rule, optimize_too: true } : rule
      );
      const { steps, executed } = exerciseProofs(temp, { inputs });
      expect(executed.length).toBe(4);
      for (const mode of ['o3', 'o3_crates']) {
        const args = steps.get(`app/verdict.${mode}`);
        expect(args).toContain('--no-fallback');
        expect(args).toContain('--bodies');
        expect(args).toContain('-O3');
        expect(args.includes('--whole-program')).toBe(mode === 'o3');
        expect(args.slice(-4)).toEqual(steps.get('app/verdict').slice(-4));
        expect(executed).toContain(args[args.indexOf('--output') + 1]);
      }
      expect(() =>
        exerciseProofs(temp, { inputs, fail: 'app/verdict.o3_crates' })
      ).toThrow(/Failed Rattle proofs/u);
    });
  });
  for (const failure of [
    { fail: 'middle/bodies' },
    { fail: 'middle/typing' },
    { fail: 'app/verdict' },
    { fail: 'app/verdict.baseline' },
    { status: 0 },
    { stdout: 'seen' },
  ]) {
    it(`rejects a failed proof or mismatched result ${JSON.stringify(failure)}`, () => {
      fixture((temp) =>
        expect(() => exerciseProofs(temp, failure)).toThrow(
          /Failed Rattle proofs/u
        )
      );
    });
  }

  it('refuses a proved program whose dependency opted out', () => {
    fixture((temp) => {
      const inputs = proofRules.map((rule) =>
        rule.name === 'base' ? { ...rule, proved: false } : rule
      );
      expect(() => exerciseProofs(temp, { inputs })).toThrow(
        /Missing Rattle dependency/u
      );
    });
  });
});
