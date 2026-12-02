use strict;
use warnings;

sub double {
    my ($value) = @_;
    return $value * 2;
}

sub apply_twice {
    my ($callback, $value) = @_;
    return $callback->($callback->($value));
}

my $operation = \&double;
print(apply_twice($operation, 7) . "\n");
print(apply_twice(sub {
    my ($value) = @_;
    return $value + 3;
}, 7) . "\n");
