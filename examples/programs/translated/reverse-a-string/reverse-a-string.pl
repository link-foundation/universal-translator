# Reverse the scalar values in a text

use strict;
use warnings;

# Universal Translator Unicode scalar operation: ut_scalar_characters
use utf8;
binmode STDOUT, ':encoding(UTF-8)';
sub ut_scalar_characters {
    my ($text) = @_;
    return [split //, $text];
}

my $input = "a😀é";
my $reversed = "";
my $characters = ut_scalar_characters($input);
for my $scalar (@{$characters}) {
    $reversed = $scalar . $reversed;
}
print($reversed . "\n");
