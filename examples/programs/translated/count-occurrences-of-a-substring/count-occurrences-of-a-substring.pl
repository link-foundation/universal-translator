# Count non-overlapping occurrences of a substring

use strict;
use warnings;

# Universal Translator Unicode scalar operation: ut_scalar_length
use utf8;
binmode STDOUT, ':encoding(UTF-8)';
sub ut_scalar_length {
    return length($_[0]);
}

# Universal Translator Unicode scalar operation: ut_scalar_slice
use utf8;
binmode STDOUT, ':encoding(UTF-8)';
sub ut_scalar_slice {
    my ($text, $start, $end) = @_;
    $start = 0 if $start < 0;
    return '' if $end <= $start || $start >= length($text);
    return substr($text, $start, $end - $start);
}

# Universal Translator Unicode scalar operation: ut_scalar_compare
use utf8;
binmode STDOUT, ':encoding(UTF-8)';
sub ut_scalar_compare {
    return $_[0] cmp $_[1];
}

sub occurrences {
    my ($haystack, $needle) = @_;
    my $width = ut_scalar_length($needle);
    if ($width == 0) {
        return 0;
    }
    my $count = 0;
    my $index = 0;
    my $size = ut_scalar_length($haystack);
    while ($index + $width <= $size) {
        if (ut_scalar_compare(ut_scalar_slice($haystack, $index, $index + $width), $needle) == 0) {
            $count += 1;
            $index += $width;
        } else {
            $index += 1;
        }
    }
    return $count;
}

print(occurrences("😀a😀a😀", "😀a") . "\n");
print(occurrences("aaaaa", "aa") . "\n");
print(occurrences("😀", "") . "\n");
