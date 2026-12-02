# Check if a text reads the same in both directions

use strict;
use warnings;

# Universal Translator Unicode scalar operation: ut_scalar_length
use utf8;
binmode STDOUT, ':encoding(UTF-8)';
sub ut_scalar_length {
    return length($_[0]);
}

# Universal Translator Unicode scalar operation: ut_scalar_at
use utf8;
binmode STDOUT, ':encoding(UTF-8)';
sub ut_scalar_at {
    my ($text, $index) = @_;
    return '' if $index < 0 || $index >= length($text);
    return substr($text, $index, 1);
}

# Universal Translator Unicode scalar operation: ut_scalar_compare
use utf8;
binmode STDOUT, ':encoding(UTF-8)';
sub ut_scalar_compare {
    return $_[0] cmp $_[1];
}

sub palindrome {
    my ($input) = @_;
    my $size = ut_scalar_length($input);
    for my $index (0 .. $size - 1) {
        my $first = ut_scalar_at($input, $index);
        my $last_ = ut_scalar_at($input, $size - $index - 1);
        if (ut_scalar_compare($first, $last_) != 0) {
            return "no";
        }
    }
    return "yes";
}

print(palindrome("😀a😀") . "\n");
print(palindrome("😀ab") . "\n");
print(palindrome("") . "\n");
