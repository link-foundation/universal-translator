import { rubySource } from '../../examples/rosetta/priority/ruby.mjs';
import { probeRecipes } from './probe-recipes.mjs';

await probeRecipes(['ruby'], rubySource);
