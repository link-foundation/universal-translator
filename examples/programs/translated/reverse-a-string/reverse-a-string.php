<?php

// Reverse the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_characters
function ut_scalar_characters($text) {
    return preg_split('//u', $text, -1, PREG_SPLIT_NO_EMPTY);
}

$input = "a😀é";
$reversed = "";
$characters = ut_scalar_characters($input);
foreach ($characters as $scalar) {
    $reversed = $scalar . $reversed;
}
echo $reversed . "\n";
