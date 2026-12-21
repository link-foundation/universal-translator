import {
  luaSource,
  luaProfiles,
} from '../../examples/rosetta/priority/lua.mjs';
import { probeRecipes } from './probe-recipes.mjs';

await probeRecipes(luaProfiles, luaSource);
