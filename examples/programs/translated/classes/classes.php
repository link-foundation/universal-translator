<?php

class Counter {
    public $value;
    public function __construct($value) {
        $this->value = $value;
    }
    public function increase($amount) {
        $this->value = $this->value + $amount;
    }
    public function read() {
        return $this->value;
    }
}

$first = new Counter(3);
$second = new Counter(7);
$first->increase(2);
echo $first->read() . "\n";
echo $second->read() . "\n";
