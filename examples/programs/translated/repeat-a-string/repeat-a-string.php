<?php

// Repeat a text a given number of times
function repeat($text, $count) {
    $result = "";
    for ($index = 0; $index < $count; $index++) {
        $result = $result . $text;
    }
    return $result;
}

echo repeat("ha", 5) . "\n";
echo repeat("*", 3) . "\n";
