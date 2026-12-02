<?php

function makeAdder($offset) {
    $scale = 2;
    $add = function ($value) use ($offset, $scale) {
        return $value + $offset * $scale;
    };
    return $add;
}

$addSix = makeAdder(3);
$addTen = makeAdder(5);
echo $addSix(10) . "\n";
echo $addTen(10) . "\n";
echo $addSix(20) . "\n";
