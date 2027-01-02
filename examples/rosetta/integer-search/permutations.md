# Permutation indices and cycles

## Shelf rearrangements (14235)

Run `node examples/rosetta/permutation-cycles.mjs`. The [example](../permutation-cycles.mjs)
uses one-based positions. A one-line permutation lists the old position
of each new letter, including unchanged trailing letters. Cycles follow
each letter forward. They omit fixed points and start at the smallest
member. The outer array lists the cycles in order of those starting points.

For example, `compose(steps[2], steps[3], 15)` applies Wednesday's move
and then Thursday's. The inverse reverses each cycle. The order counts
applications until every letter is home. The sign is −1 for an odd
number of transpositions and +1 for an even number.

```text
Mon -> Tue SPOILUNDERYACHT
10 14 7 8 9 13 3 4 11 12 5 2 6 1 15 (1 14 2 12 10) (3 7) (4 8) (5 11 9) (6 13) order 30 sign -1
Tue -> Wed DRAINSTYLEPOUCH
8 10 12 4 7 1 15 11 5 9 2 3 6 13 14 (1 6 13 14 15 7 5 9 10 2 11 8) (3 12) order 12 sign 1
Wed -> Thu DITCHSYRUPALONE
1 4 7 14 15 6 8 2 13 11 3 9 12 5 10 (2 8 7 3 11 10 15 5 14 4) (9 12 13) order 30 sign -1
Thu -> Fri SOAPYTHIRDUNCLE
6 13 11 10 7 3 5 2 8 1 9 14 4 12 15 (1 10 4 13 2 8 9 11 3 6) (5 7) (12 14) order 10 sign -1
Fri -> Sat SHINEPARTYCLOUD
1 7 8 12 15 4 3 9 6 5 13 14 2 11 10 (2 13 11 14 12 4 6 9 8 3 7) (5 10 15) order 33 sign 1
Sat -> Sun RADIOLUNCHTYPES
8 7 15 3 13 12 14 4 11 2 9 10 6 5 1 (1 15 3 4 8) (2 10 12 6 13 5 14 7) (9 11) order 40 sign 1
Sun -> Mon HANDYCOILSERUPT
10 2 8 3 12 9 5 4 6 15 14 1 7 13 11 (1 12 5 7 13 14 11 15 10) (3 4 8) (6 9) order 18 sign -1
Thu -> Wed 1 8 11 2 14 6 3 7 12 15 10 13 9 4 5 (2 4 14 5 15 10 11 3 7 8) (9 13 12)
Wed -> Fri (1 10 15 7 6) (2 9 14 13 11 4 8 5 12) SOAPYTHIRDUNCLE
Whole week identity
```

The portable inputs carry all seven permutations as three groups of five
base-16 digits, least significant position first. The two programs follow
the forward and inverse maps respectively. For each day they print the
15 cycle lengths in shelf order, the order of the whole permutation and
a parity bit (0 for sign +1 and 1 for −1). One program counts even cycles
once each. The other counts every position except the smallest in each
cycle, giving the number of transpositions modulo two.

## Factorial base (12168)

Run `node examples/rosetta/factoradic.mjs`. The [example](../factoradic.mjs)
moves the selected item to the front of the remaining suffix by rotating
the intervening items one place to the right. The remaining items retain
their relative order. For example, `unrank('0123', [2, 0, 1])` chooses
2, then 0, then 3, leaving 1. Each digit uses a radix equal to the current
suffix length, including each ten as a single card in a deck.

The lexicographic successor method on page 5877 finds the next permutation
by exchanging the pivot and reversing a suffix. Factorial digits allow
direct access to a chosen rank without generating the preceding ranks.
For sequential enumeration the example shares rotations along common
prefixes and undoes each rotation on return. This visits all 11! leaves
with one array and a recursion depth of 11. The two supplied shuffle codes
are followed by a reproducible third code with digit `17 * (i + 5) % (52 - i)`
at zero-based index `i`.

```text
0.0.0 -> 0123
0.0.1 -> 0132
0.1.0 -> 0213
0.1.1 -> 0231
0.2.0 -> 0312
0.2.1 -> 0321
1.0.0 -> 1023
1.0.1 -> 1032
1.1.0 -> 1203
1.1.1 -> 1230
1.2.0 -> 1302
1.2.1 -> 1320
2.0.0 -> 2013
2.0.1 -> 2031
2.1.0 -> 2103
2.1.1 -> 2130
2.2.0 -> 2301
2.2.1 -> 2310
3.0.0 -> 3012
3.0.1 -> 3021
3.1.0 -> 3102
3.1.1 -> 3120
3.2.0 -> 3201
3.2.1 -> 3210
11 positions 39916800
39.49.7.47.29.30.2.12.10.3.29.37.33.17.12.31.29.34.17.25.2.4.25.4.1.14.20.6.21.18.1.1.1.4.0.5.15.12.4.3.10.10.9.1.6.5.5.3.0.0.0 -> A♣3♣7♠4♣10♦8♦Q♠K♥2♠10♠4♦7♣J♣5♥10♥10♣K♣2♣3♥5♦J♠6♠Q♣5♠K♠A♦3♦Q♥8♣6♦9♠8♠4♠9♥A♠6♥5♣2♦7♥8♥9♣6♣7♦A♥J♦Q♦9♦2♥3♠J♥4♥K♦
51.48.16.22.3.0.19.34.29.1.36.30.12.32.12.29.30.26.14.21.8.12.1.3.10.4.7.17.6.21.8.12.15.15.13.15.7.3.12.11.9.5.5.6.6.3.4.0.3.2.1 -> 2♣5♣J♥4♥J♠A♠5♥A♣6♦Q♠9♣3♦Q♥J♣10♥K♣10♣5♦7♥10♦3♠8♥10♠7♠6♥5♠K♥4♦A♥4♣2♥9♦Q♣8♣7♦6♣3♥6♠7♣2♦J♦9♥A♦Q♦8♦4♠K♦K♠3♣2♠8♠9♠
33.0.19.38.9.29.3.24.1.23.3.26.9.33.19.7.33.24.17.12.9.8.9.12.17.24.7.19.9.3.1.3.9.0.15.0.9.9.3.7.9.1.9.6.1.3.3.4.1.0.1 -> 7♦A♠7♥Q♣4♠8♦10♠Q♦Q♠J♦8♠4♦K♥7♣A♦2♠4♣2♦2♥8♥J♥Q♥9♥3♥3♦5♣A♥10♣5♥7♠J♠5♠9♦K♠6♣9♠A♣K♣6♥5♦8♣3♠2♣J♣10♥10♦6♦3♣4♥6♠9♣K♦
```

The portable inputs compute the 24 rows as decimal numbers with implicit
leading zeroes. Pad to seven digits and split after the third. One program
selects items from a decimal pool and the other enumerates distinct triples
and recovers the factorial digits by counting smaller remaining items.
The last row computes 11! arithmetically. Enumeration and card shuffles
are checked separately in the native JavaScript tests.
