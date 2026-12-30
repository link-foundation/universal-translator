use strict;
use warnings;
require "./common_library.pl";

sub ut_obj_new436f756e746572 {
    my ($value) = @_;
    my $ut_obj_self = map_create();
    map_set($ut_obj_self, "tag", 0);
    map_set($ut_obj_self, ".value", $value);
    return $ut_obj_self;
}

sub ut_obj_body0v696e637265617365 {
    my ($ut_obj_self, $amount) = @_;
    map_set($ut_obj_self, ".value", (map_get($ut_obj_self, ".value") + $amount));
    return 0;
}

sub ut_obj_body0r72656164 {
    my ($ut_obj_self) = @_;
    return map_get($ut_obj_self, ".value");
}

sub ut_obj_call696e637265617365 {
    my ($ut_obj_self, $ut_obj_arg1) = @_;
    if (map_get($ut_obj_self, "tag") == 0) {
        return ut_obj_body0v696e637265617365($ut_obj_self, $ut_obj_arg1);
    }
    return map_get($ut_obj_self, "missing method");
}

sub ut_obj_call72656164 {
    my ($ut_obj_self) = @_;
    if (map_get($ut_obj_self, "tag") == 0) {
        return ut_obj_body0r72656164($ut_obj_self);
    }
    return map_get($ut_obj_self, "missing method");
}

my $first = ut_obj_new436f756e746572(3);
my $second = ut_obj_new436f756e746572(7);
ut_obj_call696e637265617365($first, 2);
print(ut_obj_call72656164($first) . "\n");
print(ut_obj_call72656164($second) . "\n");
