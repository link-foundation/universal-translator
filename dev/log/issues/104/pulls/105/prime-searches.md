# Two further prime searches

[Factorial primes, page 14387](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Factorial-primes/00-TASK.txt)
asks for the first ten primes one away from a factorial, starting with
1!. Both inputs in `examples/rosetta/integer-search/factorial-primes.mjs`
split the factorial at its last three decimal digits. The largest high
part is 87,178,291. JavaScript splits trial squares directly, while
Python updates the square by differences and tests divisors of the
form 6k ± 1 after the trivial cases. The bias of 999 minus the low
part makes comparison of high parts sufficient, including equality
at perfect squares such as 7! + 1. Run the numeric output through
`bun examples/rosetta/display-text.mjs` to see equations ending with
`14!-1=87178291199`. The arbitrary precision extension is excluded.

[Super-Poulet numbers, page 14391](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Super-Poulet-numbers/00-TASK.txt)
asks for the first twenty composite Poulet numbers satisfying the
divisor condition. The inputs in `examples/rosetta/integer-search/pseudoprimes.mjs`
read exponents in opposite directions. JavaScript tests all odd proper
divisors above 1. Python visits divisor pairs and cancels the factor
of two modulo each odd divisor. The Python search skips multiples of
3, 5 and 7. If distinct primes p and q divide a solution then pq must
pass, so reducing the exponent pq − 1 modulo q − 1 shows that q divides
2^(p−1) − 1. For p = 3 the only odd factor is 3, and for 5 and 7
the only other possible prime is the already excluded 3. The three
prime squares all fail. The last answer is 31609, so modular products
remain below 2^31. The optional search above one million is excluded.

## Verification

The [focused log](evidence/prime-searches.txt) records the reproduction
commands, fixture checks, four passing tests, native Python, SQLite,
JavaScript and overflow-trapping C runs, formatting and lint checks.
The independent checker in `experiments/issue-104/check-prime-searches.py`
uses exact factorials, integer square roots and modular powers. It
also reruns both programs for each page with the requested counts
reduced by three and compares the resulting prefixes. Other native
toolchains were outside this sample.

The full Fermat pseudoprime search on page 14390 exceeded the
translator's SQL control flow budget during an experiment. No fixture
for that page or changes to the limits are included here.
