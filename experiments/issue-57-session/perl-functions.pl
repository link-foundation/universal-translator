use strict;
use warnings;
use Pod::Functions ();
use JSON::PP ();

# perl experiments/issue-57-session/perl-functions.pl > data/runtime/perl-functions.json
# Include bareword operators such as q and tr, listed with delimiters in perlfunc.
my @names = sort grep { /^[a-z]+[a-z0-9_]*$/ } map { (split m{/})[0] } keys %Pod::Functions::Type;
print "[\n  ", join(",\n  ", map { JSON::PP::encode_json($_) } @names), "\n]\n";
