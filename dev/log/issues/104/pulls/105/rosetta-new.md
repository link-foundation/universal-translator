# Additional Rosetta contracts

The divisibility job now includes two tasks with independent JavaScript and
Python programs. The fixture builder produced 123 textual profiles and two
binary formats per task.

* [Page 1579](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Factors-of-a-Mersenne-number/00-TASK.txt) asks for a factor of M929.
  JavaScript consumes low bits of the exponent first. Python filters
  candidates modulo eight and squares from the highest bit down. Both
  found 13007. The test divides the exact 929-bit integer by that factor
  and checks its primality.
* [Page 18599](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Wolstenholme-numbers/00-TASK.txt)
  allows fewer terms at the arithmetic limit. Term 13 is 40,799,043,101,
  beyond signed 32-bit integers. Each of the first 12 reduced numerators
  is followed by a primality flag. The primes are 5 and 266681. JavaScript
  reduces the fraction after each addition. Python accumulates over the
  square of the least common multiple of 1 through 12. All the numerators
  are odd because the denominator with the largest power of two occurs
  once in each prefix. Python can therefore skip even trial divisors.

Native Python matched both fixtures. The focused integer-search suite
passed both page checks and both scheduling checks, including readbacks
from JavaScript, Python, Go, Rust, JVM, LLVM, Rocq and SQL. Two independent
BigInt checks passed in `js/tests/rosetta-prime-tests.test.js`.

## Hash join

[Page 9802](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Hash-join/00-TASK.txt)
uses the supplied five-row tables. The collections job compares seven
joined rows, each serialized as age, name ID, character ID and nemesis ID.
The name IDs for Jonah, Alan, Glory and Popeye are 5, 2, 7 and 4. The
nemesis IDs for Whales, Spiders, Ghosts, Zombies and Buffy are 1 through 5.
The name ID modulo four maps the four distinct names to separate buckets.
JavaScript stores two row IDs per bucket. Python stores a head per bucket
and a next link per row. Both scan A in input order and preserve the order
of B within each key. Both Alan rows have two matches and Popeye has none.

The focused page and scheduling tests passed. Native Python also matched
the published table after decoding the integer IDs.
