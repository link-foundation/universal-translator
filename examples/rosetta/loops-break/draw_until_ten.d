import std.stdio : writeln;

// Universal Translator bounded random operation: ut_random_below2
version (UT_REPLAY_RANDOM) {
    extern(C) ulong ut_host_random_below(ulong limit);
}
long ut_random_below2(long limit) {
    version (UT_REPLAY_RANDOM) {
        return cast(long) ut_host_random_below(cast(ulong) limit);
    } else {
        import std.random : uniform;
        return uniform(0L, limit);
    }
}

void main() {
    while (true) {
        immutable candidate = ut_random_below2(20);
        writeln(candidate);
        if (candidate == 10) {
            break;
        }
        writeln(ut_random_below2(20));
    }
}
