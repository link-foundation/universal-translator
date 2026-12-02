function square(value: number): number {
    return value * value;
}

function addOne(value: number): number {
    return value + 1;
}

function compose(outer: (arg0: number) => number, inner: (arg0: number) => number): (arg0: number) => number {
    return (value: number) => outer(inner(value));
}

const squareAfterAdd = compose(square, addOne);
const addAfterSquare = compose(addOne, square);
console.log(squareAfterAdd(4));
console.log(addAfterSquare(4));
console.log(compose(squareAfterAdd, addAfterSquare)(2));
