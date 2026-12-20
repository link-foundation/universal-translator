# Copy the entire input file to a new file without changing its bytes.

use strict;
use warnings;
use utf8;
use open qw(:std :encoding(UTF-8));
require "common_library.pl";

my $contents = read_file("input.txt");
write_file("output.txt", $contents);
