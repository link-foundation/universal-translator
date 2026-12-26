// Rust sends a JSON body over stdin. HTTP input is never parsed as CLI flags.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { discoverRequest } from '../questions/discovery.js';
import { liveRequest } from './api.js';

async function dispatch(operation, request) {
  if (operation === 'tree-sitter') {
    const { treeSitterRequest } =
      await import('../grammar/tree-sitter-bridge.js');
    return treeSitterRequest(request);
  }
  if (operation === 'discover') {
    return discoverRequest(request);
  }
  return liveRequest(operation, request, {
    allowRegexRules: process.argv[3] === '--allow-regex-rules',
  });
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  try {
    const request = JSON.parse(readFileSync(0, 'utf8'));
    const response = await dispatch(process.argv[2], request);
    process.stdout.write(`${JSON.stringify(response)}\n`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
