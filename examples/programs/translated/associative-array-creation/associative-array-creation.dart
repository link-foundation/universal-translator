import 'common_library.dart';

void main() {
    final colors = mapCreate();
    mapSet(colors, "blue", 2);
    mapSet(colors, "red", 1);
    mapSet(colors, "blue", 3);
    print(mapSize(colors));
    print(mapGet(colors, "blue"));
}
