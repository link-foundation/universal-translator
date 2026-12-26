import {createTranslator} from '../js/src/index.js';
import {writeFileSync,readFileSync} from 'node:fs';
const t=createTranslator();
const c='#include <stdbool.h>\n#include <string.h>\n'+readFileSync('experiments/issue-81/key-path.c','utf8');
const cpp=t.translate(c,'c','cpp');
writeFileSync('/tmp/parity81-build/translated.hpp',cpp);
const prelude='typedef unsigned char u8;enum { CS_INVALID_CONDITION=255 };struct cs_cond_tmp;struct cs_cond_key { const char *name; u8 cmd; const struct cs_cond_key *children; u8 (*parser)(char*,struct cs_cond_tmp*); };\n';
writeFileSync('/tmp/parity81-build/back.c',prelude+t.translate(cpp,'cpp','c'));
for (const id of ['php','cpp','swift']) writeFileSync('/tmp/parity81-build/program.'+id,t.translate('function zeroFirst(list){list[0]=0;} const values=[5,6]; zeroFirst(values); console.log(values[0]);','javascript',id));
