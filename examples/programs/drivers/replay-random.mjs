import { pathToFileURL } from 'node:url';
import installReplay from './replay-random.cjs';

const [runtime, , program, fixture, ...args] = process.argv;
const verify = installReplay(JSON.parse(fixture));
process.argv = [runtime, program, ...args];
await import(pathToFileURL(program));
verify();
