class Square:
    def __init__(self, side):
        self.side = side
    def area(self):
        return self.side * self.side

class Rectangle:
    def __init__(self, width, height):
        self.width = width
        self.height = height
    def area(self):
        return self.width * self.height

def show_area(shape):
    print(shape.area())

show_area(Square(4))
show_area(Rectangle(4, 5))
