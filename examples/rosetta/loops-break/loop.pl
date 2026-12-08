use strict;
use warnings;

# Universal Translator bounded random operation: ut_random_below2
sub ut_random_below2 {
    return int(rand($_[0]));
}

while (1) {
    my $first = ut_random_below2(20);
    print $first, "\n";
    if ($first == 10) {
        last;
    }
    my $second = ut_random_below2(20);
    print $second, "\n";
}
