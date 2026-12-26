<?php

require_once __DIR__ . '/common_library.php';

$queue = queueCreate();
queueEnqueue($queue, 1);
queueEnqueue($queue, 2);
echo queuePeek($queue) . "\n";
echo queueDequeue($queue) . "\n";
echo queueDequeue($queue) . "\n";
echo queueSize($queue) . "\n";
