# Compare texts in Unicode scalar order

use strict;
use warnings;

# Universal Translator Unicode scalar operation: ut_scalar_compare
use utf8;
binmode STDOUT, ':encoding(UTF-8)';
sub ut_scalar_compare {
    return $_[0] cmp $_[1];
}

print(ut_scalar_compare("😀", "") . "\n");
print(ut_scalar_compare("cat", "catalog") . "\n");
print(ut_scalar_compare("café", "café") . "\n");
print(ut_scalar_compare("é", "é") . "\n");
