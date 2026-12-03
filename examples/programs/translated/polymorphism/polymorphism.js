class Square {
    constructor(side) {
        this.side = side;
    }
    area() {
        return this.side * this.side;
    }
}

class Rectangle {
    constructor(width, height) {
        this.width = width;
        this.height = height;
    }
    area() {
        return this.width * this.height;
    }
}

function showArea(shape) {
    console.log(shape.area());
}

showArea(new Square(4));
showArea(new Rectangle(4, 5));
