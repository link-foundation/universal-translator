use strict;
use warnings;

# Universal Translator UTF-16 operation: ut_utf16_length
use utf8;
use Encode ();
sub ut_utf16_length {
    return length(Encode::encode("UTF-16LE", $_[0])) / 2;
}

# Find an absolute value and count the elements of an array and a string.
my $signed_value = -4;
my $items = [1, 2, 3];
my $text = "a😀";
print(abs($signed_value) . "\n");
print(scalar(@{$items}) . "\n");
print(ut_utf16_length($text) . "\n");
