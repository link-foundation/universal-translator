<?php

require_once __DIR__ . '/common_library.php';

$colors = mapCreate();
mapSet($colors, "blue", 2);
mapSet($colors, "red", 1);
mapSet($colors, "blue", 3);
echo mapSize($colors) . "\n";
echo mapGet($colors, "blue") . "\n";
