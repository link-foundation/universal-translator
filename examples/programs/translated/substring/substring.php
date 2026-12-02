<?php

// Extract a range by scalar position

// Universal Translator Unicode scalar operation: ut_scalar_slice
function ut_scalar_slice($text, $start, $end) {
    $start = max(0, $start);
    return implode('', array_slice(preg_split('//u', $text, -1, PREG_SPLIT_NO_EMPTY), $start, max(0, $end - $start)));
}

$input = "a😀éz";
echo ut_scalar_slice($input, 1, 4) . "\n";
echo ut_scalar_slice($input, -2, 2) . "\n";
echo ut_scalar_slice($input, 4, 2) . "\n";
