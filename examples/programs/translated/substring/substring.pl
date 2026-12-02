# Extract a range by scalar position

use strict;
use warnings;

# Universal Translator Unicode scalar operation: ut_scalar_slice
use utf8;
binmode STDOUT, ':encoding(UTF-8)';
sub ut_scalar_slice {
    my ($text, $start, $end) = @_;
    $start = 0 if $start < 0;
    return '' if $end <= $start || $start >= length($text);
    return substr($text, $start, $end - $start);
}

my $input = "a😀éz";
print(ut_scalar_slice($input, 1, 4) . "\n");
print(ut_scalar_slice($input, -2, 2) . "\n");
print(ut_scalar_slice($input, 4, 2) . "\n");
