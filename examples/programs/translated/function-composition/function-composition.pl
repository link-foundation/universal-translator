use strict;
use warnings;

sub square {
    my ($value) = @_;
    return $value * $value;
}

sub add_one {
    my ($value) = @_;
    return $value + 1;
}

sub compose {
    my ($outer, $inner) = @_;
    return sub {
        my ($value) = @_;
        return $outer->($inner->($value));
    };
}

my $square_after_add = compose(\&square, \&add_one);
my $add_after_square = compose(\&add_one, \&square);
print($square_after_add->(4) . "\n");
print($add_after_square->(4) . "\n");
print(compose($square_after_add, $add_after_square)->(2) . "\n");
