<?php

function applyToEach($callback) {
    $values = [1, 2, 3];
    foreach ($values as $value) {
        echo $callback($value) . "\n";
    }
}

applyToEach(function ($value) {
    return $value * 3;
});
