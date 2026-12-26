import {createTranslator} from '../js/src/index.js';
const t=createTranslator();
const src='function zeroFirst(list) { list[0] = 0; } const values = [5, 6]; zeroFirst(values); console.log(values[0]);';
for(const to of ['ruby','python','javascript','typescript','java','csharp','go','lua','julia','dart','kotlin','scala','rust','cpp','swift','swift@1','vb','d','nim','gml','php','zig','groovy','c','objc'])try{
const text=t.translate(src,'javascript',to);const meta=t.toMeta(text,to);
console.log(to,meta.functions[0]?.parameters[0].passing, JSON.stringify(text).slice(0,126))
}catch(e){console.log(to,e.message.slice(0,125))}
