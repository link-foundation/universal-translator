import { expect, it } from 'test-anywhere';
import {
  cacheable,
  cachedAsset,
} from '../../examples/universal-app/public/asset-cache.js';

const scope = 'https://example.org/translator/';
const request = { method: 'GET', url: `${scope}assets/editor-J8u_a13n.js` };
it('only caches same-scope fingerprinted GET assets', () => {
  expect(cacheable(request, scope)).toBe(true);
  for (const url of [
    scope,
    `${scope}assets/editor.js`,
    `${request.url}?text=abc`,
    request.url.replace('translator', 'another'),
    request.url.replace('example.org', 'other.org'),
  ]) {
    expect(cacheable({ ...request, url }, scope)).toBe(false);
  }
  expect(cacheable({ ...request, method: 'POST' }, scope)).toBe(false);
});

it('reuses a downloaded asset, survives storage denial and never saves errors', async () => {
  let stored;
  const cache = {
    match: async () => stored,
    put: async (_, value) => {
      stored = value;
    },
  };
  const response = { status: 200, clone: () => response };
  const open = async () => cache;
  expect(await cachedAsset(request, open, () => ({ status: 404 }))).toEqual({
    status: 404,
  });
  expect(stored).toBe(undefined);
  expect(await cachedAsset(request, open, () => response)).toBe(response);
  expect(
    await cachedAsset(request, open, () => {
      throw new Error('unnecessary fetch');
    })
  ).toBe(response);
  expect(
    await cachedAsset(
      request,
      async () => {
        throw new Error('denied');
      },
      () => response
    )
  ).toBe(response);
});
