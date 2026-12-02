use strict;
use warnings;

sub make_adder {
    my ($offset) = @_;
    my $scale = 2;
    my $add = sub {
        my ($value) = @_;
        return $value + $offset * $scale;
    };
    return $add;
}

my $add_six = make_adder(3);
my $add_ten = make_adder(5);
print($add_six->(10) . "\n");
print($add_ten->(10) . "\n");
print($add_six->(20) . "\n");
