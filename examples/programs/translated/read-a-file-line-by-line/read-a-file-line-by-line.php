<?php

// Print each line of a UTF-8 file.

require_once __DIR__ . '/common_library.php';

$lines = readFileLines("input.txt");
foreach ($lines as $line) {
    echo $line . "\n";
}
