function makeAdder(offset: number): (arg0: number) => number {
    const scale = 2;
    const add = (value: number) => value + offset * scale;
    return add;
}

const addSix = makeAdder(3);
const addTen = makeAdder(5);
console.log(addSix(10));
console.log(addTen(10));
console.log(addSix(20));
