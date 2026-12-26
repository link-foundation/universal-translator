use strict;
use warnings;
require "./common_library.pl";

sub ut_obj_new537175617265 {
    my ($side) = @_;
    my $ut_obj_self = map_create();
    map_set($ut_obj_self, "tag", 0);
    map_set($ut_obj_self, ".side", $side);
    return $ut_obj_self;
}

sub ut_obj_body0r61726561 {
    my ($ut_obj_self) = @_;
    return map_get($ut_obj_self, ".side") * map_get($ut_obj_self, ".side");
}

sub ut_obj_new52656374616e676c65 {
    my ($width, $height) = @_;
    my $ut_obj_self = map_create();
    map_set($ut_obj_self, "tag", 1);
    map_set($ut_obj_self, ".width", $width);
    map_set($ut_obj_self, ".height", $height);
    return $ut_obj_self;
}

sub ut_obj_body1r61726561 {
    my ($ut_obj_self) = @_;
    return map_get($ut_obj_self, ".width") * map_get($ut_obj_self, ".height");
}

sub ut_obj_call61726561 {
    my ($ut_obj_self) = @_;
    if (map_get($ut_obj_self, "tag") == 0) {
        return ut_obj_body0r61726561($ut_obj_self);
    }
    if (map_get($ut_obj_self, "tag") == 1) {
        return ut_obj_body1r61726561($ut_obj_self);
    }
    return map_get($ut_obj_self, "missing method");
}

sub show_area {
    my ($shape) = @_;
    print(ut_obj_call61726561($shape) . "\n");
}

show_area(ut_obj_new537175617265(4));
show_area(ut_obj_new52656374616e676c65(4, 5));
