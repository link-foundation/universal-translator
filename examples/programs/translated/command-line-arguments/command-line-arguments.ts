// Print each command-line argument in order.

import { processArguments } from './common-library.ts';

const argumentsList = processArguments(false);
for (const argument of argumentsList) {
    console.log(argument);
}
