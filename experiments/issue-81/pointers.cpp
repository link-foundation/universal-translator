#include <iostream>
using namespace std;

int main() {
    int value = 42;

    int* p1 = &value;
    int** p2 = &p1;
    int*** p3 = &p2;
    int**** p4 = &p3;
    int***** p5 = &p4;
    int****** p6 = &p5;
    int******* p7 = &p6;
    int******** p8 = &p7;
    int********* p9 = &p8;
    int********** p10 = &p9;

    **********p10 = 69;

    cout << **********p10 << endl;

    **********p10 += *********p9 + ********p8;

    cout << *******p7 << endl;

    ******p6 = *****p5 * ****p4;

    cout << ***p3 << endl;
    cout << **p2 << endl;
    cout << *p1 << endl;
    cout << value << endl;

    return 0;
}
