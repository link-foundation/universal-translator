import { describe, it, expect } from 'test-anywhere';
import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';

const WORKFLOW_DIR = '.github/workflows';

function readWorkflow(fileName) {
  return readFileSync(`${WORKFLOW_DIR}/${fileName}`, 'utf8').replaceAll(
    '\r\n',
    '\n'
  );
}

function listWorkflowFiles() {
  return readdirSync(WORKFLOW_DIR).filter((file) => /\.ya?ml$/.test(file));
}

function listCheckouts(workflow) {
  // Resolve aliases before inspecting credentials, including on retry steps.
  return Object.entries(parse(workflow).jobs).flatMap(([job, { steps = [] }]) =>
    steps
      .filter(({ uses }) => /^actions\/checkout@/iu.test(uses))
      .map((step) => {
        const value = step.with?.['persist-credentials'];
        return {
          job,
          persists: value === true || value === 'true',
          drops: value === false || value === 'false',
        };
      })
  );
}

// The only jobs allowed to keep the job token in .git/config are the ones
// whose steps write back to the remote using the checkout's built-in token:
// the version commit pushes. Every other checkout must drop the credential so
// a compromised install script or a workspace upload cannot read it.
const JOBS_THAT_PUSH = new Set(['release', 'instant-release']);

describe('checkout credential persistence (artipacked)', () => {
  it('resolves aliased inputs and detects implicit defaults and unsafe retries', () => {
    const steps = listCheckouts(`jobs:
  verify:
    steps:
      - uses: actions/checkout@v7
        with: &inputs
          persist-credentials: false
      - uses: actions/checkout@v7
        with: *inputs
      - uses: actions/checkout@v7
        # persist-credentials: false
      - uses: actions/checkout@v7
        with: &unsafe
          persist-credentials: 'true'
      - uses: actions/checkout@v7
        with: *unsafe
`);
    expect(steps.map(({ drops }) => drops)).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
    expect(steps.map(({ persists }) => persists)).toEqual([
      false,
      false,
      false,
      true,
      true,
    ]);
  });

  it('drops the credential on every checkout in a job that does not push', () => {
    const offenders = [];

    for (const file of listWorkflowFiles()) {
      for (const checkout of listCheckouts(readWorkflow(file))) {
        if (JOBS_THAT_PUSH.has(checkout.job)) {
          continue;
        }
        if (!checkout.drops) {
          offenders.push(`${file}:${checkout.job}`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });

  it('keeps a credential for every job that pushes, and only those', () => {
    const persisting = [];

    for (const file of listWorkflowFiles()) {
      const label = `${WORKFLOW_DIR}/${file}`;
      for (const checkout of listCheckouts(readWorkflow(file))) {
        if (checkout.persists) {
          persisting.push(`${label}:${checkout.job}`);
        }
        if (!checkout.persists && !checkout.drops) {
          persisting.push(`${label}:${checkout.job} (implicit default)`);
        }
      }
    }

    const expected = [
      '.github/workflows/release.yml:release',
      '.github/workflows/release.yml:instant-release',
    ].sort();

    expect(persisting.sort()).toEqual(expected);
  });
});
