<?php
// Universal Translator bounded random operation: ut_random_below2
function ut_random_below2($limit) {
    if ($limit < 1) {
        throw new \InvalidArgumentException("Invalid bounded random draw");
    }
    if (\defined('UT_RANDOM_REPLAY') && UT_RANDOM_REPLAY) {
        return \ut_host_random_below($limit);
    }
    $space = \mt_getrandmax() + 1.0;
    $accepted = $space - \fmod($space, $limit);
    do {
        $draw = \mt_rand();
    } while ($draw >= $accepted);
    return $draw % $limit;
}

while (true) {
    $selected = ut_random_below2(20);
    echo $selected, "\n";
    if ($selected === 10) {
        break;
    }
    echo ut_random_below2(20), "\n";
}
