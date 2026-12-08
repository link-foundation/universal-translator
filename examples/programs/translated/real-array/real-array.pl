use strict;
use warnings;

# Real array values retain their fractional part when stored and read.
my $measurements = [1.0, 2.5];
$measurements->[0] = $measurements->[0] + 2.75;
$measurements->[1] = $measurements->[1] - 43;
print(scalar(@{$measurements}) . "\n");
print($measurements->[0] . "\n");
print($measurements->[1] . "\n");
