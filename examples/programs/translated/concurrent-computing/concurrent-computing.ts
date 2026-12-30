import { threadStart, threadJoin } from './common-library.ts';

function count(): number {
    return 6 * 7;
}

function double(): number {
    return 2 * 11;
}

function startCount(): number {
    return threadStart(count);
}

function collect(worker: number): number {
    return threadJoin(worker);
}

const first = startCount();
const second = threadStart(double);
console.log(collect(first));
console.log(threadJoin(second));
