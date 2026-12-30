use strict;
use warnings;
require "./common_library.pl";

my $colors = map_create();
map_set($colors, "red", 3);
map_set($colors, "blue", 2);
map_set($colors, "amber", 1);
my $keys = map_keys($colors);
for my $key (@{$keys}) {
    print($key . " " . map_get($colors, $key) . "\n");
}
