<?php

// Count the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_length
function ut_scalar_length($text) {
    return count(preg_split('//u', $text, -1, PREG_SPLIT_NO_EMPTY));
}

$input = "a😀é";
echo ut_scalar_length($input) . "\n";
echo ut_scalar_length("") . "\n";
