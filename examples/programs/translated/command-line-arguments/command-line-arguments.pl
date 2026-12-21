# Print each command-line argument in order.

use strict;
use warnings;
require "common_library.pl";

my $arguments_list = process_arguments(0);
for my $argument (@{$arguments_list}) {
    print($argument . "\n");
}
