<?php

// Count non-overlapping occurrences of a substring

// Universal Translator Unicode scalar operation: ut_scalar_length
function ut_scalar_length($text) {
    return count(preg_split('//u', $text, -1, PREG_SPLIT_NO_EMPTY));
}

// Universal Translator Unicode scalar operation: ut_scalar_slice
function ut_scalar_slice($text, $start, $end) {
    $start = max(0, $start);
    return implode('', array_slice(preg_split('//u', $text, -1, PREG_SPLIT_NO_EMPTY), $start, max(0, $end - $start)));
}

// Universal Translator Unicode scalar operation: ut_scalar_compare
function ut_scalar_compare($left, $right) {
    $order = strcmp($left, $right);
    return ($order > 0) - ($order < 0);
}

function occurrences($haystack, $needle) {
    $width = ut_scalar_length($needle);
    if ($width === 0) {
        return 0;
    }
    $count = 0;
    $index = 0;
    $size = ut_scalar_length($haystack);
    while ($index + $width <= $size) {
        if (ut_scalar_compare(ut_scalar_slice($haystack, $index, $index + $width), $needle) === 0) {
            $count += 1;
            $index += $width;
        } else {
            $index += 1;
        }
    }
    return $count;
}

echo occurrences("😀a😀a😀", "😀a") . "\n";
echo occurrences("aaaaa", "aa") . "\n";
echo occurrences("😀", "") . "\n";
