import { lucky } from './lucky.mjs';
import { literals, floatingLiterals } from './literals.mjs';
import { callbacks, callbackFixture } from './callbacks.mjs';
import { binaryTasks, binaryFixture } from './binary-codecs.mjs';
import { samplingTasks, samplingFixture } from './sampling.mjs';
import { functions, functionFixture } from './functions.mjs';
import { characterTasks, characterFixture } from './character-input.mjs';
import { games, gameFixture } from './guessing.mjs';
import { dictionaries, dictionaryFixture } from './dictionary.mjs';
import { lineTasks, lineFixture } from './line-input.mjs';
import { fileTasks, fileFixture } from './file-input.mjs';
import { options, optionFixture } from './options.mjs';

// Generation and verification must exercise the same sets of examples.
export const fixtureGroups = [
  [[...callbacks, literals, floatingLiterals], callbackFixture],
  [binaryTasks, binaryFixture],
  [functions, functionFixture],
  [samplingTasks, samplingFixture],
  [lineTasks, lineFixture],
  [games, gameFixture],
  [dictionaries, dictionaryFixture],
  [characterTasks, characterFixture],
  [fileTasks, fileFixture],
  [[options, lucky], optionFixture],
];
