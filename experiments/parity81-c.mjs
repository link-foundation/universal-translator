import {createTranslator} from '../js/src/index.js';
import {languageSyntax} from '../js/src/formal/languages.js';
import {tokenize} from '../js/src/formal/lexer.js';
import {readFileSync} from 'node:fs';
const t=createTranslator();
const src=readFileSync('experiments/issue-81/key-path.c','utf8');
for(const [text,from] of [['#include <string.h>\n#include <stdbool.h>\n'+src,'c'],[t.translate(src,'c','cpp'),'cpp'],['struct X* find(struct X *x){ return x->next == NULL ? x : x->next; }','c']]){
try{console.log(tokenize(text,{...languageSyntax(from),quotes:["'",'"']}).filter(t=>['directive'].includes(t.type)||['::','std','static_cast','size_t'].includes(t.value)).map(({type,value,rawSpan})=>[type,value.slice(0,12),rawSpan]))}catch(e){console.log(e.message)}
try{console.log(t.translate(text,from,from==='c'?'cpp':'c').slice(0,260))}catch(e){console.log(e.message)}}
