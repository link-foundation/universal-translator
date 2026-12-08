<?php

final class UniversalTranslatorDrawReplay {
    private static $bound;
    private static $values;
    private static $position = 0;
    private static $failed = false;

    public static function install() {
        self::$bound = (int)getenv('UT_NATIVE_RANDOM_BOUND');
        self::$values = array_map('intval', explode(',', getenv('UT_NATIVE_RANDOM_VALUES')));
        register_shutdown_function(array(__CLASS__, 'checkConsumed'));
    }

    public static function draw($bound) {
        if ($bound !== self::$bound) {
            self::fail('random draw bound differs from fixture');
        }
        if (!isset(self::$values[self::$position])) {
            self::fail('random draw after fixture exhaustion');
        }
        return self::$values[self::$position++];
    }

    public static function checkConsumed() {
        if (!self::$failed && self::$position !== count(self::$values)) {
            self::fail('program stopped with unused random draws');
        }
    }

    private static function fail($message) {
        self::$failed = true;
        fwrite(STDERR, $message . PHP_EOL);
        exit(1);
    }
}

function ut_host_random_below($bound) {
    return UniversalTranslatorDrawReplay::draw($bound);
}

define('UT_RANDOM_REPLAY', true);
UniversalTranslatorDrawReplay::install();
