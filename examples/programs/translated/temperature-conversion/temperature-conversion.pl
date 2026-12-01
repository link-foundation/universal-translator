use strict;
use warnings;

# Convert temperatures between Celsius and Fahrenheit
sub to_fahrenheit {
    my ($celsius) = @_;
    return $celsius * 9.0 / 5.0 + 32.0;
}

sub to_celsius {
    my ($fahrenheit) = @_;
    return ($fahrenheit - 32.0) * 5.0 / 9.0;
}

print(to_fahrenheit(37.5) . "\n");
print(to_fahrenheit(-17.5) . "\n");
print(to_celsius(99.5) . "\n");
print(to_celsius(0.5) . "\n");
