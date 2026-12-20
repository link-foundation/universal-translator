<?php

// Copy the entire input file to a new file without changing its bytes.

require_once __DIR__ . '/common_library.php';

$contents = utReadFile("input.txt");
writeFile("output.txt", $contents);
