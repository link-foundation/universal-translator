<?php

function report($sample) {
    echo preg_match_all('/./us', $sample), "\n";
    echo strlen($sample), "\n";
}

report("møøse");
report("𝔘𝔫𝔦𝔠𝔬𝔡𝔢");
report("J̲o̲s̲é̲");
report("");
