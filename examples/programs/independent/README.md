Independent implementations can use different algorithms from the JavaScript
reference with the same task name. The existing native verifier discovers
this directory and compares original and translated execution results with
that reference in both engines, including the common-library route.

Each new source also needs a regression that preserves its own ontology through
translation. `repeat-a-string.py` uses Python text multiplication, while the
JavaScript reference uses a loop. The text-repetition tests verify their equal
output and the independent source's recursive meaning in JavaScript and Rust.
The `hand-written` fixtures continue to require structural correspondence with
the reference as well as native arithmetic contracts.
