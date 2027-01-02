import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { runCli } from '../../bin/universal-translator.js';
import { discoverRequest } from '../src/questions/discovery.js';
import { discoverQuestion, formatMeta, translateLive } from '../src/index.js';

const prompt = 'How full is the battery?';
const examples = [
  { data: { battery: { level: 80, remaining: 75 } }, expected: 80 },
];
const result = (data) => new globalThis.Response(JSON.stringify(data));
const evidence = [
  { text: 'Use battery.remaining for the battery.', votes: 200 },
  { text: 'Battery: battery["level"]', votes: 40 },
  { text: 'Use battery.level', votes: 10 },
  { text: 'Unrelated clock.time', votes: 9000 },
];

describe('verified question discovery', () => {
  it('uses the same verified result on the CLI and Rust companion', async () => {
    const request = { source: prompt, to: 'python', examples, evidence };
    const input = JSON.stringify(request);
    let output;
    const status = await runCli(['discover', '-'], {
      read: () => input,
      write: (text) => {
        output = text;
      },
    });
    assert.equal(status, 0);
    const bridge = execFileSync('node', ['js/src/live/bridge.js', 'discover'], {
      input,
      encoding: 'utf8',
    });
    assert.deepEqual(JSON.parse(output), JSON.parse(bridge));
    assert.equal(JSON.parse(output).path, 'battery.level');
    assert.throws(
      () => discoverRequest({ ...request, examples: [] }),
      /model examples/u
    );
    assert.throws(
      () => discoverRequest({ ...request, publicSearch: true }),
      /model examples/u
    );
  });
  it('tries relevant evidence by votes, simplifying and checking every candidate', async () => {
    const answer = await discoverQuestion(prompt, 'javascript', {
      evidence,
      examples,
    });
    assert.equal(answer.path, 'battery.level');
    assert.match(formatMeta(answer.meta), /name battery.level/u);
    assert.deepEqual(
      answer.attempts.map(({ votes, passed }) => [votes, passed]),
      [
        [200, false],
        [40, true],
      ]
    );
    assert.match(answer.code, /return data.battery.level/u);
  });
  it('checks a known path locally and never calls public search for it', async () => {
    const answer = await discoverQuestion(
      'Which CPU your machine has?',
      'javascript',
      {
        publicSearch: 'CPU model',
        fetch: () => assert.fail('Unnecessary public query'),
        verify: ({ code }) => code.includes('cpus()[0]?.model'),
      }
    );
    assert.equal(answer.path, 'machine.cpu');
    assert.deepEqual(answer.errors, []);
  });
  it('keeps queries separate from private examples and recovers from a provider failure', async () => {
    const calls = [];
    const fetch = async (address, options) => {
      const url = new URL(address);
      calls.push(url);
      assert.equal(options.credentials, 'omit');
      assert.equal(options.redirect, 'error');
      if (url.hostname === 'api.github.com') {
        return new globalThis.Response('', { status: 429 });
      }
      if (url.hostname === 'registry.npmjs.org') {
        return result({
          objects: [
            {
              package: {
                name: 'battery',
                description: 'Use battery.state',
                links: { npm: 'package' },
              },
            },
          ],
        });
      }
      if (url.pathname.endsWith('/advanced')) {
        return result({ items: [{ question_id: 123 }] });
      }
      assert.equal(url.pathname, '/2.3/questions/123/answers');
      return result({
        items: [
          {
            body: '<p>JavaScript battery.remaining</p>',
            score: 400,
            answer_id: 1,
          },
          {
            body: '<p>JavaScript battery[&quot;level&quot;]; throw Error()</p>',
            score: 201,
            is_accepted: true,
            answer_id: 2,
          },
        ],
      });
    };
    const answer = await discoverQuestion(prompt, 'javascript', {
      examples,
      publicSearch: 'battery javascript',
      fetch,
    });
    assert.equal(calls.length, 4);
    assert.ok(calls.every((url) => !url.href.includes('full')));
    assert.deepEqual(answer.errors, [
      { provider: 'github', message: 'HTTP 429' },
    ]);
    assert.equal(answer.attempts[1].url, 'https://stackoverflow.com/a/2');
    assert.equal(answer.attempts[1].accepted, true);
    assert.doesNotMatch(answer.code, /throw Error/u);
  });
  it('formalizes a native operation and tests it separately from source text', async () => {
    const answer = await discoverQuestion(
      'How do I read the runtime release?',
      'javascript',
      {
        evidence: [{ text: 'The runtime exposes process.version.' }],
        api: 'program',
        verify: ({ path, code }) =>
          path === 'program.version' &&
          code.includes('return process.version;'),
      }
    );
    assert.equal(answer.path, 'program.version');
  });
});

describe('verification failures', () => {
  it('honors provider backoff and exposes failures without inventing an answer', async () => {
    await assert.rejects(
      discoverQuestion(prompt, 'json', {
        publicSearch: 'battery',
        examples,
        fetch: async (address) => {
          const url = new URL(address);
          if (url.hostname === 'api.github.com') {
            return result({
              items: [
                {
                  body: 'Battery: battery.charge',
                  html_url: 'doc',
                  reactions: { '+1': 30 },
                },
              ],
            });
          }
          if (url.hostname === 'api.stackexchange.com') {
            return result({ backoff: 120 });
          }
          return result({ objects: [] });
        },
      }),
      (error) =>
        error.attempts.length === 1 &&
        !error.attempts[0].passed &&
        error.errors[0].message.includes('backoff')
    );
    await assert.rejects(
      discoverQuestion(prompt, 'python', { evidence }),
      /independent verifier/u
    );
    await assert.rejects(
      discoverQuestion(prompt, 'python', {
        publicSearch: 'https://example.com',
        examples,
      }),
      /short public/u
    );
    await assert.rejects(
      discoverQuestion(prompt, 'python', {
        evidence,
        verify: () => {
          throw new Error('Rejected');
        },
      }),
      (error) => error.attempts[0].reason === 'Rejected'
    );
  });
  it('never invokes getters to validate a projection', async () => {
    const data = {
      battery: {
        get level() {
          throw new Error('Accessor was called');
        },
      },
    };
    await assert.rejects(
      discoverQuestion(prompt, 'json', {
        evidence,
        examples: [{ data, expected: 80 }],
      }),
      (error) => error.attempts.every((item) => !item.reason)
    );
  });
});

describe('trusted live discovery', () => {
  it('retains the original prompt, verified code and failed experiments', async () => {
    const result = await translateLive(
      { source: prompt, to: 'javascript' },
      { discovery: { evidence, examples } }
    );
    assert.equal(result.left, prompt);
    assert.equal(result.views[0].source, prompt);
    assert.match(result.views[0].meta, /battery.level/u);
    assert.match(result.right, /return data.battery.level/u);
    assert.deepEqual(result.results, []);
    assert.deepEqual(
      result.discovery.attempts.map((entry) => entry.passed),
      [false, true]
    );
  });
  it('does not send a request after cancellation', async () => {
    const controller = new globalThis.AbortController();
    controller.abort();
    await assert.rejects(
      translateLive(
        { source: prompt, to: 'python' },
        {
          signal: controller.signal,
          discovery: { publicSearch: 'battery', examples },
        }
      ),
      /abort/iu
    );
  });
});

it('verifies complete chains against every example without walking accessors', async () => {
  let reads = 0;
  const rows = [60, 15].map((level) => ({
    data: {
      device: {
        get hidden() {
          reads++;
          return { level };
        },
        battery: { initial: 60, level },
      },
    },
    expected: level,
  }));
  const answer = await discoverQuestion(
    'Quel est le niveau de charge ?',
    'python',
    {
      examples: rows,
      evidence: [
        { text: 'charge device.battery[0]', votes: 500 },
        { text: 'charge device.battery["bad.name"]', votes: 400 },
        { text: 'charge device.battery.bad_key', votes: 300 },
        { text: 'charge device.hidden.level', votes: 200 },
        { text: 'charge device.battery.initial', votes: 110 },
        { text: 'charge device[&quot;battery&quot;].level', votes: 1 },
      ],
    }
  );
  assert.equal(reads, 0);
  assert.equal(answer.path, 'device.battery.level');
  assert.deepEqual(
    answer.attempts.map(({ passed }) => passed),
    [false, false, true]
  );
  assert.match(answer.code, /data\["device"\]\["battery"\]\["level"\]/u);
  const local = await discoverRequest({
    source: 'device.battery.level の値は何ですか？',
    from: 'japanese',
    to: 'json',
    examples: rows,
  });
  assert.equal(local.code, '$.device.battery.level\n');
});
