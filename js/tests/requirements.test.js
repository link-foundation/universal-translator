import { describe, expect, it } from 'test-anywhere';

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  checkRequirements,
  layerSources,
} from '../../scripts/check-requirements.mjs';

describe('requirements gate', () => {
  it('checks nested source modules and tolerates empty directories', () => {
    const root = mkdtempSync(join(tmpdir(), 'ut-layout-'));
    try {
      mkdirSync(join(root, 'empty'));
      mkdirSync(join(root, 'dialect'));
      writeFileSync(join(root, 'dialect', 'reader.rs'), 'use crate::formal;');
      writeFileSync(join(root, 'names.js'), 'export const words = [];');
      expect(layerSources(root).sort()).toEqual([
        join('dialect', 'reader.rs'),
        'names.js',
      ]);
    } finally {
      rmSync(root, { recursive: true });
    }
  });

  it('reports every requirement as done or blocked with a reason', async () => {
    const results = await checkRequirements();
    expect(results.length).toBeGreaterThan(10);
    for (const { id, status, problems } of results) {
      expect([id, ...problems]).toEqual([id]);
      expect(['done', 'blocked']).toContain(status);
    }
  });
});
