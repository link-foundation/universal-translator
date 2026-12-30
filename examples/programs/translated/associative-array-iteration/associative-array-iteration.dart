import 'common_library.dart';

void main() {
    final colors = mapCreate();
    mapSet(colors, "red", 3);
    mapSet(colors, "blue", 2);
    mapSet(colors, "amber", 1);
    final keys = mapKeys(colors);
    for (final key in keys) {
        print("${key} ${mapGet(colors, key)}");
    }
}
