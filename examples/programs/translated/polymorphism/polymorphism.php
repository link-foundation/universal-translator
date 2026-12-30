<?php

class Square {
    public $side;
    public function __construct($side) {
        $this->side = $side;
    }
    public function area() {
        return $this->side * $this->side;
    }
}

class Rectangle {
    public $width;
    public $height;
    public function __construct($width, $height) {
        $this->width = $width;
        $this->height = $height;
    }
    public function area() {
        return $this->width * $this->height;
    }
}

function showArea($shape) {
    echo $shape->area() . "\n";
}

showArea(new Square(4));
showArea(new Rectangle(4, 5));
