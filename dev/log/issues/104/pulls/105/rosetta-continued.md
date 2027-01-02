# Three prime searches

The programs in `examples/rosetta/integer-search/wheel-searches.mjs`
share a primality test. The Python programs check divisibility by 2 and
3 before trying divisors of the form 6k ± 1 through the square root.
The JavaScript programs test each integer divisor in turn. All three
pages compute their results by searching the specified sequence.

- [Iccanobif primes, page 18580](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Iccanobif-primes/00-TASK.txt)
  finds the first ten prime reversals in Fibonacci order. JavaScript
  consumes the low digits first and Python consumes the high digits
  first. The eighth and ninth terms are 64901 and 52057 in that order.
  The last term is 393121. The optional digit counts are excluded.
- [One-two primes, page 18638](https://github.com/acmeism/RosettaCodeData/blob/main/Task/One-two-primes/00-TASK.txt)
  requests up to twenty entries and explicitly allows a shorter list
  when limited by the numeric type. The shared signed 32-bit targets
  fit the first ten answers, ending at 1111111121. Even the smallest
  eleven-digit candidate exceeds the range. JavaScript implements
  decimal carries restricted to digits 1 and 2. Python decodes increasing
  binary counters. Each width stops on its smallest prime.
- [Wieferich primes, page 13648](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Wieferich-primes/00-TASK.txt)
  checks every prime p below 5000 for 2^(p−1) ≡ 1 modulo p². JavaScript
  squares using base-64 digits so the largest intermediate is below
  64 × 5000². Python keeps two base-p digits and discards terms divisible
  by p². Exactly 1093 and 3511 qualify.

## Verification

[Focused run](evidence/rosetta-continued.log) reproduced all three
fixtures and passed five integer suite checks, including the job size
and scheduling checks. ESLint and Prettier passed. Native C with
`-ftrapv`, Python and SQLite agreed on every output. Other target
toolchains were outside the sampled native runs.

The checker independently sieves possible divisors through 46340,
uses string reversal for Fibonacci values, and tests decimal strings
in lexicographic order for each width. Reducing either ten-term search
to eight terms reproduced the corresponding prefix. For Wieferich
primes it also compares every one of the 669 Python residues against
three-argument `pow`, including all negative cases.

Run with Bun, Python, cc, javac and wat2wasm available.

```sh
ids="18580 18638 13648"
bun --smol experiments/issue-57-session/build-integer-search.mjs --check $ids
python experiments/issue-104/check-new-contracts.py $ids
bun --smol test js/tests/rosetta-integer-search.test.js -t 'room for slow|schedules every|page (18580|18638|13648)$'
```
