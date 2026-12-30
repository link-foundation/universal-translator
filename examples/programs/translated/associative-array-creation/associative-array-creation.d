import std.stdio;
import common_library;

void main() {
    auto colors = mapCreate();
    mapSet(colors, "blue", 2);
    mapSet(colors, "red", 1);
    mapSet(colors, "blue", 3);
    writeln(mapSize(colors));
    writeln(mapGet(colors, "blue"));
}
