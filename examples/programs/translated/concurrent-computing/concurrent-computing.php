<?php

require_once __DIR__ . '/common_library.php';

function count_() {
    return 6 * 7;
}

function double() {
    return 2 * 11;
}

function startCount() {
    return threadStart("count_");
}

function collect($worker) {
    return threadJoin($worker);
}

$first = startCount();
$second = threadStart("double");
echo collect($first) . "\n";
echo threadJoin($second) . "\n";
