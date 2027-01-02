# Exact arithmetic and sequences

## Exponentiation

[Integer exponents](../exponentiation.py) multiply by successive squares
and overload `**` for the same integer and floating bases. The independent
programs for page 959 compute the numerator and denominator of 1.5 raised
to the fifth power separately. They print 243 and 32 for that case.
[Exponentiation order](../exponentiation-order.py) labels the default
and explicit groupings on page 10021. The [portable tests](exponentiation.mjs)
compare the three values with repeated multiplication.

```sh
python3 examples/rosetta/exponentiation.py
python3 examples/rosetta/exponentiation-order.py
bun --smol experiments/issue-104/probe-modular.mjs 959 10021
```

## Engel expansion

Run `python3 examples/rosetta/engel.py` to expand the three decimal
approximations of π, e and √2 and their high-precision counterparts.
[The native example](../engel.py) converts each decimal directly to
a fraction and recovers the exact input from every digit, displaying at
most thirty. The [portable programs](engel.mjs) print all the digits of
the three shorter inputs followed by a zero after each list. The second
algorithm keeps the high and low parts separate so doubling the remainder
fits signed 32-bit arithmetic.

## Goodstein sequence

[The task text](https://rosettacode.org/wiki/Special:PermanentLink/420446) places
a zero before the seed and would next require base one. The
[linked sequence](https://oeis.org/A266201) starts with the seed at
index zero and first changes base two to base three. The
[Python example](../goodstein.py) prints both conventions, applying
the same base changes after the seed and retaining zero once reached.
Each section has eight rows of ten values and the diagonal from 0 to 16.

The [portable examples](goodstein.mjs) use the OEIS offset. The initial
80 outputs contain the first ten terms for seeds 0 through 7, including
their diagonal entries. The remaining six integers give the quotient
and remainder of each diagonal entry for 8, 9 and 10 divided by one
million. This keeps both output fields within signed 32-bit range.
The native test independently checks both 16th entries using the 27
powers produced by the first base change.

```sh
python3 examples/rosetta/goodstein.py
bun --smol test js/tests/rosetta-exact-arithmetic.test.js -t 'Goodstein|20290'
```

## Greedy Egyptian fractions (10075)

Run `python3 examples/rosetta/egyptian.py` for the three expansions and
the records through denominators 99 and 999. For each limit the first
row shows the longest expansion and the second shows the largest final
denominator. The search keeps the first reduced fraction in denominator
order on ties. Equivalent unreduced inputs give the same greedy expansion.

The [portable examples](egyptian.mjs) print the whole part of each of the
three samples followed by seven base-10000 words per unit denominator,
least significant first. Seven zeros end each row. For these inputs the
numerator reaches one before the denominator outgrows the working range.
Both versions multiply the two factors of that final denominator in
columns, including the 25-digit denominator for 5/121. The native test
checks each greedy step and the remaining numerator using BigInt.

```sh
bun --smol test js/tests/rosetta-exact-arithmetic.test.js -t 'Egyptian|10075'
```
