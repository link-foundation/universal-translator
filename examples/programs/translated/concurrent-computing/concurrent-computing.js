import { threadStart, threadJoin } from './common-library.mjs';

function count() {
    return 6 * 7;
}

function double() {
    return 2 * 11;
}

function startCount() {
    return threadStart(count);
}

function collect(worker) {
    return threadJoin(worker);
}

const first = startCount();
const second = threadStart(double);
console.log(collect(first));
console.log(threadJoin(second));
