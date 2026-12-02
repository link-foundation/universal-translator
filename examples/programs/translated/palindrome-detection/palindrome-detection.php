<?php

// Check if a text reads the same in both directions

// Universal Translator Unicode scalar operation: ut_scalar_length
function ut_scalar_length($text) {
    return count(preg_split('//u', $text, -1, PREG_SPLIT_NO_EMPTY));
}

// Universal Translator Unicode scalar operation: ut_scalar_at
function ut_scalar_at($text, $index) {
    $characters = preg_split('//u', $text, -1, PREG_SPLIT_NO_EMPTY);
    return isset($characters[$index]) ? $characters[$index] : "";
}

// Universal Translator Unicode scalar operation: ut_scalar_compare
function ut_scalar_compare($left, $right) {
    $order = strcmp($left, $right);
    return ($order > 0) - ($order < 0);
}

function palindrome($input) {
    $size = ut_scalar_length($input);
    for ($index = 0; $index < $size; $index++) {
        $first = ut_scalar_at($input, $index);
        $last = ut_scalar_at($input, $size - $index - 1);
        if (ut_scalar_compare($first, $last) !== 0) {
            return "no";
        }
    }
    return "yes";
}

echo palindrome("😀a😀") . "\n";
echo palindrome("😀ab") . "\n";
echo palindrome("") . "\n";
