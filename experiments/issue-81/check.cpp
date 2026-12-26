// Provide the types the caller of the submitted C function owns.
#include <cassert>
#include <cstring>

using u8 = unsigned char;
static constexpr u8 CS_INVALID_CONDITION = 255;
struct cs_cond_tmp {};
struct cs_cond_key {
    const char* name;
    u8 cmd;
    const cs_cond_key* children;
    u8 (*parser)(char*, cs_cond_tmp*);
};

#include "translated.hpp"

static u8 parse(char* tail, cs_cond_tmp*) {
    return std::strcmp(tail, "one.two") ? CS_INVALID_CONDITION : 9;
}

int main() {
    cs_cond_tmp tmp;
    const cs_cond_key* match = nullptr;
    cs_cond_key leaf[] = {{"b", 2, nullptr, nullptr}, {}};
    cs_cond_key root[] = {{"a", 3, leaf, nullptr}, {"@", 0, nullptr, parse}, {}};
    u8 command = 1;
    char nested[] = "a.b";
    char prefix[] = "@one.two";
    char bad[] = "@invalid";
    char missing[] = "a.bc";
    assert(cs_find_key_r(nested, root, &match, &command, &tmp));
    assert(match == leaf && command == 6);
    assert(cs_find_key_r(prefix, root, &match, &command, &tmp));
    assert(match == root + 1 && command == 15);
    assert(!cs_find_key_r(bad, root, &match, &command, &tmp));
    assert(!cs_find_key_r(missing, root, &match, &command, &tmp));
    assert(command == 15);
}
