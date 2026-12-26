import {createTranslator,scalarLanguageIds} from '../js/src/index.js';
const t=createTranslator();
for(const src of ['x + 1','square(3)','"hello"','print(2)','def main():\n    return 42\n\nprint(main())','def square(n):\n    return n*n','name = "hello"\nprint(f"Name: {name}")','x = 1\nprint(f"n = {x + 3}")','print("literal #{value} ${value}")']) {
console.log('INPUT',src);
for(const to of scalarLanguageIds)try{let out=t.translateFragment(src,'python',to); console.log(to,JSON.stringify(out),JSON.stringify(t.translateFragment(out,to,'python')))}catch(e){console.log(to, e.message)}}
