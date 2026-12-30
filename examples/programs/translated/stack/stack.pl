use strict;
use warnings;
require "./common_library.pl";

my $stack = stack_create();
stack_push($stack, 1);
stack_push($stack, 2);
print(stack_peek($stack) . "\n");
print(stack_pop($stack) . "\n");
print(stack_pop($stack) . "\n");
print(stack_size($stack) . "\n");
