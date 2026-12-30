<?php

require_once __DIR__ . '/common_library.php';

$stack = stackCreate();
stackPush($stack, 1);
stackPush($stack, 2);
echo stackPeek($stack) . "\n";
echo stackPop($stack) . "\n";
echo stackPop($stack) . "\n";
echo stackSize($stack) . "\n";
