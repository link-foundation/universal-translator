# Print each line of a UTF-8 file.

use strict;
use warnings;
require "common_library.pl";

my $lines = read_file_lines("input.txt");
for my $line (@{$lines}) {
    print($line . "\n");
}
