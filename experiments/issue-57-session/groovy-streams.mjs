// Feed only the hermetic stream-only cases to groovy-streams.groovy.
// Files, arguments and replay tapes need the ordinary native harness.
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { braceSource } from '../../examples/rosetta/priority/dart-groovy.mjs';
for await (const line of createInterface({ input: process.stdin })) {
  const { pageid,rows }=JSON.parse(line);
  const { runs } = JSON.parse(readFileSync(new URL(`../../examples/rosetta/${pageid}.json`,import.meta.url),'utf8'));
  const streams = runs.every(run=>Object.keys(run).every(k=>k==='input'||k==='stdout'));
  if(process.argv[2]==='--other'){
    if(!streams) console.log(line);
  } else if (streams){
    console.log(JSON.stringify({pageid,source:braceSource(rows,'groovy'),runs}));
  }
}
