class Square {
    side: any;
    constructor(side: any) {
        this.side = side;
    }
    area() {
        return this.side * this.side;
    }
}

class Rectangle {
    width: any;
    height: any;
    constructor(width: any, height: any) {
        this.width = width;
        this.height = height;
    }
    area() {
        return this.width * this.height;
    }
}

function showArea(shape: any): void {
    console.log(shape.area());
}

showArea(new Square(4));
showArea(new Rectangle(4, 5));
