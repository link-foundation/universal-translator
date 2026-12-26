import { createTranslator,scalarLanguageIds } from '../js/src/index.js';
const t=createTranslator();
for(const source of ['def main():\n    a = 10\n    b = 20\n\nmain()','def main(x):\n    return x + 2\n\nprint(main(4))','n = 2\nn += 3\nprint(n)'])for(const to of scalarLanguageIds)try{let out=t.translate(source,'python',to);console.log(to,out);console.log('back',t.translate(out,to,'python'))}catch(e){console.log(e.message)}
