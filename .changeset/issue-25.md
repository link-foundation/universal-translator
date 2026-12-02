---
'@link-foundation/universal-translator': minor
---

Write a text built at run time as an owned `String` in Rust. Both engines infer, per scope, the variables that hold a built text and the functions that return one, and spell them with `String::new()`, `String::from`, `.clone()`, `push_str` and `format!`, with `&` where a function takes a `&str`; a text that is never built stays a `&str`. The Rust reader takes these spellings, `&text` and `&mut text` back to the same meta program. Rust no longer declines `text-building` in `data/ontology/support.lino`, so `repeat-a-string` is written in Rust and checked with `rustc` like every other golden.
