<?php

function double($value) {
    return $value * 2;
}

function applyTwice($callback, $value) {
    return $callback($callback($value));
}

$operation = "double";
echo applyTwice($operation, 7) . "\n";
echo applyTwice(function ($value) {
    return $value + 3;
}, 7) . "\n";
