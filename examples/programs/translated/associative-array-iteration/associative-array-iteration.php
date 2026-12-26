<?php

require_once __DIR__ . '/common_library.php';

$colors = mapCreate();
mapSet($colors, "red", 3);
mapSet($colors, "blue", 2);
mapSet($colors, "amber", 1);
$keys = mapKeys($colors);
foreach ($keys as $key) {
    echo $key . " " . mapGet($colors, $key) . "\n";
}
