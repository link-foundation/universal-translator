class Square {
    dynamic side;
    Square(side) {
        this.side = side;
    }
    area() {
        return this.side * this.side;
    }
}

class Rectangle {
    dynamic width;
    dynamic height;
    Rectangle(width, height) {
        this.width = width;
        this.height = height;
    }
    area() {
        return this.width * this.height;
    }
}

void showArea(dynamic shape) {
    print(shape.area());
}

void main() {
    showArea(new Square(4));
    showArea(new Rectangle(4, 5));
}
