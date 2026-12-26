use strict;
use warnings;
require "./common_library.pl";

sub count {
    return 6 * 7;
}

sub double {
    return 2 * 11;
}

sub start_count {
    return thread_start(\&count);
}

sub collect {
    my ($worker) = @_;
    return thread_join($worker);
}

my $first = start_count();
my $second = thread_start(\&double);
print(collect($first) . "\n");
print(thread_join($second) . "\n");
