class Square {
    def side;
    Square(side) {
        this.side = side
    }
    def area() {
        return this.side * this.side
    }
}

class Rectangle {
    def width;
    def height;
    Rectangle(width, height) {
        this.width = width
        this.height = height
    }
    def area() {
        return this.width * this.height
    }
}

void showArea(Object shape) {
    println(shape.area())
}

showArea(new Square(4))
showArea(new Rectangle(4, 5))
