package ReplayPerlRandom;
use strict;
use warnings;

my $bound = $ENV{UT_NATIVE_RANDOM_BOUND};
my @tape = split /,/, $ENV{UT_NATIVE_RANDOM_VALUES};
open my $progress, '>>', $ENV{UT_NATIVE_RANDOM_PROGRESS} or die $!;

sub record {
    my $length = syswrite($progress, $_[0], 1);
    die "cannot record random draw: $!\n" unless defined($length) && $length == 1;
}

*CORE::GLOBAL::rand = sub (;$) {
    if (@_ != 1 || $_[0] != $bound) {
        record('B');
        die "random draw bound differs from fixture\n";
    }
    if (!@tape) {
        record('E');
        die "random draw after fixture exhaustion\n";
    }
    record('+');
    return shift @tape;
};

1;
