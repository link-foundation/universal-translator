function square(value) {
    return value * value;
}

function addOne(value) {
    return value + 1;
}

function compose(outer, inner) {
    return (value) => outer(inner(value));
}

const squareAfterAdd = compose(square, addOne);
const addAfterSquare = compose(addOne, square);
console.log(squareAfterAdd(4));
console.log(addAfterSquare(4));
console.log(compose(squareAfterAdd, addAfterSquare)(2));
