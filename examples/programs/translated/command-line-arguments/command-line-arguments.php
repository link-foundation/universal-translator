<?php

// Print each command-line argument in order.

require_once __DIR__ . '/common_library.php';

$argumentsList = processArguments(false);
foreach ($argumentsList as $argument) {
    echo $argument . "\n";
}
