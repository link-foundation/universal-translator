import {
  braceProfiles,
  braceSource,
} from '../../examples/rosetta/priority/dart-groovy.mjs';
import { probeRecipes } from './probe-recipes.mjs';

await probeRecipes(braceProfiles, braceSource);
