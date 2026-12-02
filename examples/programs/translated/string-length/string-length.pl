# Count the scalar values in a text

use strict;
use warnings;

# Universal Translator Unicode scalar operation: ut_scalar_length
use utf8;
binmode STDOUT, ':encoding(UTF-8)';
sub ut_scalar_length {
    return length($_[0]);
}

my $input = "a😀é";
print(ut_scalar_length($input) . "\n");
print(ut_scalar_length("") . "\n");
