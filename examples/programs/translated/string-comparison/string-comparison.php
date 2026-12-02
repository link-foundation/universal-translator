<?php

// Compare texts in Unicode scalar order

// Universal Translator Unicode scalar operation: ut_scalar_compare
function ut_scalar_compare($left, $right) {
    $order = strcmp($left, $right);
    return ($order > 0) - ($order < 0);
}

echo ut_scalar_compare("😀", "") . "\n";
echo ut_scalar_compare("cat", "catalog") . "\n";
echo ut_scalar_compare("café", "café") . "\n";
echo ut_scalar_compare("é", "é") . "\n";
