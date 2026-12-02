<?php

function square($value) {
    return $value * $value;
}

function addOne($value) {
    return $value + 1;
}

function compose($outer, $inner) {
    return function ($value) use ($inner, $outer) {
        return $outer($inner($value));
    };
}

$squareAfterAdd = compose("square", "addOne");
$addAfterSquare = compose("addOne", "square");
echo $squareAfterAdd(4) . "\n";
echo $addAfterSquare(4) . "\n";
echo compose($squareAfterAdd, $addAfterSquare)(2) . "\n";
