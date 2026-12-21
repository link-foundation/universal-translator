# Print each line of a UTF-8 file.

use strict;
use warnings;
use utf8;
use open qw(:std :encoding(UTF-8));
require "common_library.pl";

my $lines = read_file_lines("input.txt");
for my $line (@{$lines}) {
    print($line . "\n");
}
