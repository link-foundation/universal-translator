# December 20 · Command-line and dictionary programs

## Command-line arguments

At d2344608, [priority group 2](https://github.com/link-foundation/universal-translator/actions/runs/50634477471/job/156245618942)
passed all 91 cases for each focus language. Both translators failed page 403
on C, C++, Java, PHP and Perl. See lines 2210–2220, 2313–2326 and
2352–2364 of the [job log](data/2026-12-20/job-156245618942.log.gz).
The writers lacked a representation for the process argument array.

Run `bun experiments/issue-57-session/probe-rosetta-targets.mjs 403 c,cpp,java,php,perl`.
The [five failures](data/2026-12-20/args42-red.log.gz) became
[five passes](data/2026-12-20/args42-native.log.gz) through the JavaScript
translator. Page 403 exercises empty, multiword and Unicode arguments and
strings beginning with a dash. The common library provides the arguments
for each native entry point. The Java launcher supplies no program name,
so the include-program form uses the generated class name. Both readers
check the entry point, avoid shadowed names and recognize the matching call.

The first version also changed Objective-C array handling. The
[existing Objpak test](data/2026-12-20/args42-tests.log.gz) caught this.
Only C's file and argument arrays use the file-lines representation.
Run `bun test js/tests/{objpak,standard-input,java-nio}.test.js` for the
[100 tests](data/2026-12-20/args42-green.log.gz). Check Rust execution and
historical profiles separately on the hosted runner.

## Dictionary reference

The [link check at a350b0a6](data/2026-12-20/links-50638939282.log.gz)
reported HTTP 403 at line 616 for the unversioned
`https://rosettacode.org/wiki/Unixdict.txt`. Lines 726–728 show the
challenge on the catalog API. The [next check](data/2026-12-20/links-50640552018.log.gz)
repeated it at lines 625 and 728–730. The original host no longer serves
the required list. Semordnilap revision 417610 names the mirror used by
the [dictionary instructions](../../../examples/rosetta/priority.md#unix-dictionary-tasks).
Pin that revision and retain the digest comparison for the file itself.
The checker still rejects unverified URLs. Exercise all three documentation
paths with the catalog challenge in
`bun test js/tests/{recheck-broken-links,links-workflow}.test.js`.
Compare the [reproduction](data/2026-12-20/links42-red.log.gz) with the
[30 passing tests](data/2026-12-20/links42-green.log.gz).

The [PR pipeline at 4025daf9](data/2026-12-20/pipeline-50640552268.log.gz)
passed 4,887 Bun tests and skipped two at lines 19968–19970. The required
inventory still failed at lines 288, 486 and 20284–20285. The five writer
changes exercise existing inputs, so they leave the inventory counts unchanged.
