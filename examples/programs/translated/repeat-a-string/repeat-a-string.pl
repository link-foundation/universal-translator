use strict;
use warnings;

# Repeat a text a given number of times
sub repeat {
    my ($text, $count) = @_;
    my $result = "";
    for my $index (0 .. $count - 1) {
        $result = $result . $text;
    }
    return $result;
}

print(repeat("ha", 5) . "\n");
print(repeat("*", 3) . "\n");
