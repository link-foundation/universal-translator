// Rust sends a JSON body over stdin. HTTP input is never parsed as CLI flags.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { discoverRequest } from '../questions/discovery.js';
import { liveRequest } from './api.js';

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  try {
    const request = JSON.parse(readFileSync(0, 'utf8'));
    const response =
      process.argv[2] === 'discover'
        ? await discoverRequest(request)
        : await liveRequest(process.argv[2], request, {
            allowRegexRules: process.argv[3] === '--allow-regex-rules',
          });
    process.stdout.write(`${JSON.stringify(response)}\n`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
