# Read and print one line supplied on standard input.

use strict;
use warnings;
require "common_library.pl";

my $line = read_line();
print($line . "\n");
