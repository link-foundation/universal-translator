import { describe, it, expect } from 'test-anywhere';
import { checkWorkflowPolicy } from '../../scripts/check-ci-workflows.mjs';

describe('workflow policy regression protection', () => {
  for (const spec of [
    'secretlint',
    '@secretlint/preset',
    'secretlint@latest',
    'secretlint@^13.0.7',
  ]) {
    for (const option of ['-p ', '--package=']) {
      it(`rejects unpinned package ${option}${spec}`, () => {
        expect(
          checkWorkflowPolicy(`run: npx --yes ${option}${spec} scan`).length
        ).toBeGreaterThan(0);
      });
    }
  }
  it('checks every package option and a continued shell command', () => {
    expect(
      checkWorkflowPolicy('run: npx -p good@1.2.3 -p bad scan').length
    ).toBe(1);
    expect(
      checkWorkflowPolicy('run: npx -p good@1.2.3 \\\n  --package bad scan')
        .length
    ).toBe(1);
    expect(
      checkWorkflowPolicy(
        'run: npx -p secretlint@13.0.7 -p @secretlint/preset@13.0.7 scan'
      )
    ).toEqual([]);
  });
  it('requires pinned Linux runner labels and ignores comments', () => {
    expect(
      checkWorkflowPolicy('os: [ubuntu-24.04, macos-latest, windows-latest]')
    ).toContain('Use Linux hosted runners in CI');
    expect(checkWorkflowPolicy('runs-on: ubuntu-latest')).toEqual([
      'Pin hosted runners to an explicit image',
    ]);
    expect(
      checkWorkflowPolicy('# runs-on: ubuntu-latest\nruns-on: macos-15')
    ).toEqual(['Use Linux hosted runners in CI']);
    expect(
      checkWorkflowPolicy(
        '# runs-on: windows-latest\nruns-on: ubuntu-24.04-arm'
      )
    ).toEqual([]);
  });
  it('rejects zizmor version drift and versions unsupported by the pinned action', () => {
    const workflow =
      'uses: zizmorcore/zizmor-action@v0.6.4\nwith:\n  version: 1.30.1\nrun: pipx run zizmor==1.30.1\n# pipx run zizmor==1.30.1';
    expect(checkWorkflowPolicy(workflow)).toEqual([]);
    expect(
      checkWorkflowPolicy(workflow.replace('zizmor==1.30.1', 'zizmor==1.29.0'))
        .length
    ).toBeGreaterThan(0);
    expect(
      checkWorkflowPolicy(workflow.replaceAll('1.30.1', '9.0.0')).length
    ).toBeGreaterThan(0);
  });
  // The Native translation job warned "Node.js 20 is deprecated" for
  // actions/cache@v4 on every run while the checks stayed green.
  it('rejects action majors that still run on Node.js 20', () => {
    expect(
      checkWorkflowPolicy(
        [
          '      uses: actions/cache@v4',
          '      uses: actions/cache/restore@v4',
          '      uses: actions/download-artifact@v6',
        ].join('\n')
      )
    ).toEqual([
      'actions/cache@v4 runs on deprecated Node.js 20; use v5 or later',
      'actions/cache/restore@v4 runs on deprecated Node.js 20; use v5 or later',
      'actions/download-artifact@v6 runs on deprecated Node.js 20; use v7 or later',
    ]);
    expect(
      checkWorkflowPolicy(
        [
          '      uses: actions/cache/save@v6',
          '      uses: actions/checkout@v6',
          '      # uses: actions/checkout@v4',
          '      uses: someone/else@v1',
        ].join('\n')
      )
    ).toEqual([]);
  });
});
