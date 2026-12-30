<?php

// Universal Translator UTF-16 operation: ut_utf16_length
function ut_utf16_length($text) {
    return strlen($text) - preg_match_all('/[\x80-\xbf]/', $text, $trailing)
        + preg_match_all('/[\xf0-\xf4]/', $text, $pairs);
}

// Find an absolute value and count the elements of an array and a string.
$signedValue = -4;
$items = [1, 2, 3];
$text = "a😀";
echo abs($signedValue) . "\n";
echo count($items) . "\n";
echo ut_utf16_length($text) . "\n";
