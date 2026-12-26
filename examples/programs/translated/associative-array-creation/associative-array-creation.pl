use strict;
use warnings;
require "./common_library.pl";

my $colors = map_create();
map_set($colors, "blue", 2);
map_set($colors, "red", 1);
map_set($colors, "blue", 3);
print(map_size($colors) . "\n");
print(map_get($colors, "blue") . "\n");
