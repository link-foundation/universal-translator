use strict;
use warnings;

sub apply_to_each {
    my ($callback) = @_;
    my $values = [1, 2, 3];
    for my $value (@{$values}) {
        print($callback->($value) . "\n");
    }
}

apply_to_each(sub {
    my ($value) = @_;
    return $value * 3;
});
