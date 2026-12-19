# Rectangular matrices and integer checks

The task statements came from the pinned revisions returned by
`fetchPinnedRevisions`. The catalog and the integer search generator
check the page and revision identifiers. Each fixture includes a
JavaScript reference, a separate Python solution rendered into the other
profiles, and one integer per output line.

| Page  | Revision | Output and cross-check                                                                                                                                                                                                                                                                                                                    |
| ----- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 900   | 420421   | Transpose a two-by-three matrix with a zero. Column strides and flat index conversion agree with transposing nested arrays.                                                                                                                                                                                                               |
| 11611 | 414296   | Both Kronecker products in row order, first 4 × 4 and then 9 × 12. The reference computes the two source indices for each cell. The independent solution walks the blocks from high to low digit positions. Nested arrays supply the oracle.                                                                                              |
| 3941  | 419881   | The four Luhn examples give 1, 0, 0, 1. Compare alternating weights with digit pairs. Splitting each input keeps both parts within signed 32-bit range.                                                                                                                                                                                   |
| 6970  | 419101   | Test the five listed self-describing numbers and four counterexamples. Compare repeated digit scans with a decimal histogram. Inputs have at most eight digits, so histogram counts cannot carry. A string frequency check supplies the flags.                                                                                            |
| 9224  | 419084   | Test all seventeen signed examples in order. A result represents three decimal digits, so 0 stands for 000. The error sentinel is −1. Compare stripping pairs of digits with removing the two outer digits at each step and check against string slices.                                                                                  |
| 13476 | 420773   | Print the 42 increasing triples as 126 consecutive integers. The reference uses trial division. The independent search excludes 2 because the sum would be even. Odd candidates above 5 and below 30 need only tests for divisibility by 3 and 5. A prime sieve checks every triple.                                                      |
| 18546 | 420858   | Print 149 multiplicatively perfect numbers below 500, omitting the optional 1. For n greater than one the product of all divisors is n raised to half its divisor count. Exactly four divisors are required. Count complementary pairs or multiply prime exponent increments and check against direct BigInt products of proper divisors. |
| 21058 | 417778   | Check signum on −10, 42, 0, −1 and 1 against Math.sign. The portable integer representation has a single zero.                                                                                                                                                                                                                            |

Optional stretch goals are outside this batch. The existing parameterized
integer search tests pick up both modules through the task list.

```sh
node experiments/issue-57-session/build-integer-search.mjs --check 900 3941 6970 9224 11611 13476 18546 21058
bun test js/tests/rosetta-integer-search.test.js -t 'page (900|3941|6970|9224|11611|13476|18546|21058)$'
```
