// Universal Translator bounded random operation: ut_random_below2
import 'dart:math' as ut_random_below2_math;
int Function(int) ut_random_below2 = ut_random_below2_math.Random().nextInt;

void main() {
    while (true) {
        final candidate = ut_random_below2(20);
        print(candidate);
        if (candidate == 10) {
            break;
        }
        print(ut_random_below2(20));
    }
}
