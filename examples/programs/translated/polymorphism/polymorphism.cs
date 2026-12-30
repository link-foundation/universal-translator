class Program {
    class Square {
        public dynamic side;
        public Square(dynamic side) {
            this.side = side;
        }
        public dynamic area() {
            return this.side * this.side;
        }
    }

    class Rectangle {
        public dynamic width;
        public dynamic height;
        public Rectangle(dynamic width, dynamic height) {
            this.width = width;
            this.height = height;
        }
        public dynamic area() {
            return this.width * this.height;
        }
    }

    static void ShowArea(dynamic shape) {
        System.Console.WriteLine(shape.area());
    }

    static void Main() {
        ShowArea(new Square(4));
        ShowArea(new Rectangle(4, 5));
    }
}
