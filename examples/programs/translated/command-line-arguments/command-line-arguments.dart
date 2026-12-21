// Print each command-line argument in order.

import 'common_library.dart';

void main(List<String> utNativeArgs) {
    utSetProcessArguments(utNativeArgs);
    final argumentsList = processArguments(false);
    for (final argument in argumentsList) {
        print(argument);
    }
}
