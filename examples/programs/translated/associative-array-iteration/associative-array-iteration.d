import std.stdio;
import common_library;

void main() {
    auto colors = mapCreate();
    mapSet(colors, "red", 3);
    mapSet(colors, "blue", 2);
    mapSet(colors, "amber", 1);
    string[] keys = mapKeys(colors);
    foreach (key; keys) {
        writeln(key, " ", mapGet(colors, key));
    }
}
