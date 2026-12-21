import {
  ecmaSource,
  ecmaProfiles,
} from '../../examples/rosetta/priority/ecmascript.mjs';
import { probeRecipes } from './probe-recipes.mjs';

await probeRecipes(ecmaProfiles, ecmaSource);
