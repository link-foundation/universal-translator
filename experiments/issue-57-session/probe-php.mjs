import {
  phpProfiles,
  phpSource,
} from '../../examples/rosetta/priority/php.mjs';
import { probeRecipes } from './probe-recipes.mjs';

await probeRecipes(phpProfiles, phpSource);
