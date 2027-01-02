# Captured Actions evidence

The initial [main run list](main.json.gz) contains twenty runs. The
[branch list](branch.json.gz) identifies the revisions submitted to CI.
The table links captured failures and superseded runs. Log line numbers
refer to decompressed files. The GitHub CLI sometimes cannot aggregate
a large or cancelled workflow. In those cases the log concatenates
numbered job files from the Actions archive in archive order. Each JSON
file records job IDs, steps, timestamps and results. The packer strips
terminal styling and redacts token patterns, signed query parameters,
URL credentials and IPv4-shaped strings, including dotted version strings.
GitHub also masks Actions secrets. No credentials are required to read
the local copies.

| Run | Created (UTC) | Commit | Workflow | Result | Captured data |
| --- | --- | --- | --- | --- | --- |
| [51994554544](https://github.com/link-foundation/universal-translator/actions/runs/51994554544) | 2026-12-26T19:06:57Z | `8317155e4` | Checks and release | cancelled | [log](51994554544.log.gz) · [jobs](51994554544.json.gz) |
| [52712512317](https://github.com/link-foundation/universal-translator/actions/runs/52712512317) | 2026-12-30T08:32:01Z | `033da977e` | Security | failure | [log](52712512317.log.gz) · [jobs](52712512317.json.gz) |
| [52712512369](https://github.com/link-foundation/universal-translator/actions/runs/52712512369) | 2026-12-30T08:32:01Z | `033da977e` | Broken Link Checker | failure | [log](52712512369.log.gz) · [jobs](52712512369.json.gz) |
| [52712512523](https://github.com/link-foundation/universal-translator/actions/runs/52712512523) | 2026-12-30T08:32:01Z | `033da977e` | Example app | failure | [log](52712512523.log.gz) · [jobs](52712512523.json.gz) |
| [52712512566](https://github.com/link-foundation/universal-translator/actions/runs/52712512566) | 2026-12-30T08:32:01Z | `033da977e` | Checks and release | failure | [log](52712512566.log.gz) · [jobs](52712512566.json.gz) |
| [52749559475](https://github.com/link-foundation/universal-translator/actions/runs/52749559475) | 2026-12-30T12:25:41Z | `9fd92c08d` | Security | failure | [log](52749559475.log.gz) · [jobs](52749559475.json.gz) |
| [52749559589](https://github.com/link-foundation/universal-translator/actions/runs/52749559589) | 2026-12-30T12:25:41Z | `9fd92c08d` | Workflows | failure | [log](52749559589.log.gz) · [jobs](52749559589.json.gz) |
| [52749559737](https://github.com/link-foundation/universal-translator/actions/runs/52749559737) | 2026-12-30T12:25:41Z | `9fd92c08d` | Checks and release | failure | [log](52749559737.log.gz) · [jobs](52749559737.json.gz) |
| [53142379525](https://github.com/link-foundation/universal-translator/actions/runs/53142379525) | 2027-01-01T13:04:01Z | `afa4803e6` | Checks and release | failure | [log](53142379525.log.gz) · [jobs](53142379525.json.gz) |
| [53142379710](https://github.com/link-foundation/universal-translator/actions/runs/53142379710) | 2027-01-01T13:04:02Z | `afa4803e6` | Broken Link Checker | failure | [log](53142379710.log.gz) · [jobs](53142379710.json.gz) |
| [53214733934](https://github.com/link-foundation/universal-translator/actions/runs/53214733934) | 2027-01-01T23:14:18Z | `eedfd6f3e` | Checks and release | cancelled | [log](53214733934.log.gz) · [jobs](53214733934.json.gz) |
| [53215886983](https://github.com/link-foundation/universal-translator/actions/runs/53215886983) | 2027-01-01T23:24:20Z | `d72ea5856` | Checks and release | failure | [log](53215886983.log.gz) · [jobs](53215886983.json.gz) |
| [53215889871](https://github.com/link-foundation/universal-translator/actions/runs/53215889871) | 2027-01-01T23:24:21Z | `d72ea5856` | Checks and release | failure | [log](53215889871.log.gz) · [jobs](53215889871.json.gz) |
| [53216514511](https://github.com/link-foundation/universal-translator/actions/runs/53216514511) | 2027-01-01T23:30:01Z | `0279c137c` | Checks and release | failure | [log](53216514511.log.gz) · [jobs](53216514511.json.gz) |
| [53217387228](https://github.com/link-foundation/universal-translator/actions/runs/53217387228) | 2027-01-01T23:37:36Z | `6f4a700bd` | Checks and release | cancelled | [log](53217387228.log.gz) · [jobs](53217387228.json.gz) |
| [53219352092](https://github.com/link-foundation/universal-translator/actions/runs/53219352092) | 2027-01-01T23:55:26Z | `be30a532c` | Checks and release | cancelled | [log](53219352092.log.gz) · [jobs](53219352092.json.gz) |
| [53221781179](https://github.com/link-foundation/universal-translator/actions/runs/53221781179) | 2027-01-02T00:17:23Z | `e481e718e` | Workflows | failure | [log](53221781179.log.gz) · [jobs](53221781179.json.gz) |
| [53221781293](https://github.com/link-foundation/universal-translator/actions/runs/53221781293) | 2027-01-02T00:17:23Z | `e481e718e` | Checks and release | failure | [log](53221781293.log.gz) · [jobs](53221781293.json.gz) |
| [53223680982](https://github.com/link-foundation/universal-translator/actions/runs/53223680982) | 2027-01-02T00:34:36Z | `9a5e2cc7a` | Broken Link Checker | failure | [log](53223680982.log.gz) · [jobs](53223680982.json.gz) |
| [53223680985](https://github.com/link-foundation/universal-translator/actions/runs/53223680985) | 2027-01-02T00:34:36Z | `9a5e2cc7a` | Checks and release | cancelled | [log](53223680985.log.gz) · [jobs](53223680985.json.gz) |
| [53225573798](https://github.com/link-foundation/universal-translator/actions/runs/53225573798) | 2027-01-02T00:51:36Z | `840369dad` | Broken Link Checker | failure | [log](53225573798.log.gz) · [jobs](53225573798.json.gz) |
| [53225573832](https://github.com/link-foundation/universal-translator/actions/runs/53225573832) | 2027-01-02T00:51:36Z | `840369dad` | Checks and release | failure | [log](53225573832.log.gz) · [jobs](53225573832.json.gz) |
| [53226387145](https://github.com/link-foundation/universal-translator/actions/runs/53226387145) | 2027-01-02T00:59:24Z | `c5e72b022` | Checks and release | failure | [log](53226387145.log.gz) · [jobs](53226387145.json.gz) |
| [53227797146](https://github.com/link-foundation/universal-translator/actions/runs/53227797146) | 2027-01-02T01:12:07Z | `4d87ddc40` | Checks and release | cancelled | [log](53227797146.log.gz) · [jobs](53227797146.json.gz) |
| [53228928015](https://github.com/link-foundation/universal-translator/actions/runs/53228928015) | 2027-01-02T01:22:24Z | `3a668b6c6` | Checks and release | failure | [log](53228928015.log.gz) · [jobs](53228928015.json.gz) |
| [53228932936](https://github.com/link-foundation/universal-translator/actions/runs/53228932936) | 2027-01-02T01:22:27Z | `3a668b6c6` | Checks and release | cancelled | [log](53228932936.log.gz) · [jobs](53228932936.json.gz) |
| [53230869347](https://github.com/link-foundation/universal-translator/actions/runs/53230869347) | 2027-01-02T01:40:40Z | `ea474d1eb` | Checks and release | cancelled | [log](53230869347.log.gz) · [jobs](53230869347.json.gz) |
| [53230870508](https://github.com/link-foundation/universal-translator/actions/runs/53230870508) | 2027-01-02T01:40:41Z | `ea474d1eb` | Checks and release | cancelled | [log](53230870508.log.gz) · [jobs](53230870508.json.gz) |
| [53232338222](https://github.com/link-foundation/universal-translator/actions/runs/53232338222) | 2027-01-02T01:54:46Z | `7a073b749` | Checks and release | cancelled | [log](53232338222.log.gz) · [jobs](53232338222.json.gz) |
| [53233567164](https://github.com/link-foundation/universal-translator/actions/runs/53233567164) | 2027-01-02T02:06:20Z | `f9da7ed67` | Checks and release | success | [log](53233567164.log.gz) · [jobs](53233567164.json.gz) |
| [53233570163](https://github.com/link-foundation/universal-translator/actions/runs/53233570163) | 2027-01-02T02:06:21Z | `f9da7ed67` | Checks and release | failure | [log](53233570163.log.gz) · [jobs](53233570163.json.gz) |
| [53235632727](https://github.com/link-foundation/universal-translator/actions/runs/53235632727) | 2027-01-02T02:25:51Z | `b0b9f0d14` | Checks and release | failure | [log](53235632727.log.gz) · [jobs](53235632727.json.gz) |
| [53237445736](https://github.com/link-foundation/universal-translator/actions/runs/53237445736) | 2027-01-02T02:43:21Z | `46d6965ac` | Checks and release | failure | [log](53237445736.log.gz) · [jobs](53237445736.json.gz) |
| [53237446014](https://github.com/link-foundation/universal-translator/actions/runs/53237446014) | 2027-01-02T02:43:21Z | `46d6965ac` | Checks and release | failure | [log](53237446014.log.gz) · [jobs](53237446014.json.gz) |
| [53239701830](https://github.com/link-foundation/universal-translator/actions/runs/53239701830) | 2027-01-02T03:05:25Z | `d53a7fdf2` | Checks and release | cancelled | [log](53239701830.log.gz) · [jobs](53239701830.json.gz) |
| [53243632630](https://github.com/link-foundation/universal-translator/actions/runs/53243632630) | 2027-01-02T03:42:59Z | `c86c434b4` | Checks and release | cancelled | [log](53243632630.log.gz) · [jobs](53243632630.json.gz) |
| [53243632924](https://github.com/link-foundation/universal-translator/actions/runs/53243632924) | 2027-01-02T03:42:59Z | `c86c434b4` | Checks and release | failure | [log](53243632924.log.gz) · [jobs](53243632924.json.gz) |
| [53245391566](https://github.com/link-foundation/universal-translator/actions/runs/53245391566) | 2027-01-02T04:00:47Z | `e390d4e23` | Checks and release | cancelled | [log](53245391566.log.gz) · [jobs](53245391566.json.gz) |
| [53248752183](https://github.com/link-foundation/universal-translator/actions/runs/53248752183) | 2027-01-02T04:33:25Z | `39657e76e` | Checks and release | failure | [log](53248752183.log.gz) · [jobs](53248752183.json.gz) |
| [53248753561](https://github.com/link-foundation/universal-translator/actions/runs/53248753561) | 2027-01-02T04:33:26Z | `39657e76e` | Checks and release | cancelled | [log](53248753561.log.gz) · [jobs](53248753561.json.gz) |
| [53250525191](https://github.com/link-foundation/universal-translator/actions/runs/53250525191) | 2027-01-02T04:51:22Z | `aa59afd26` | Checks and release | failure | [log](53250525191.log.gz) · [jobs](53250525191.json.gz) |
| [53250527156](https://github.com/link-foundation/universal-translator/actions/runs/53250527156) | 2027-01-02T04:51:23Z | `aa59afd26` | Checks and release | cancelled | [log](53250527156.log.gz) · [jobs](53250527156.json.gz) |
| [53250816142](https://github.com/link-foundation/universal-translator/actions/runs/53250816142) | 2027-01-02T04:54:27Z | `70cb97c40` | Checks and release | failure | [log](53250816142.log.gz) · [jobs](53250816142.json.gz) |
| [53250819821](https://github.com/link-foundation/universal-translator/actions/runs/53250819821) | 2027-01-02T04:54:29Z | `70cb97c40` | Broken Link Checker | failure | [log](53250819821.log.gz) · [jobs](53250819821.json.gz) |
| [53250819901](https://github.com/link-foundation/universal-translator/actions/runs/53250819901) | 2027-01-02T04:54:29Z | `70cb97c40` | Checks and release | cancelled | [log](53250819901.log.gz) · [jobs](53250819901.json.gz) |
| [53251056816](https://github.com/link-foundation/universal-translator/actions/runs/53251056816) | 2027-01-02T04:56:58Z | `412608352` | Checks and release | failure | [log](53251056816.log.gz) · [jobs](53251056816.json.gz) |
| [53251058567](https://github.com/link-foundation/universal-translator/actions/runs/53251058567) | 2027-01-02T04:56:59Z | `412608352` | Broken Link Checker | failure | [log](53251058567.log.gz) · [jobs](53251058567.json.gz) |
| [53251058616](https://github.com/link-foundation/universal-translator/actions/runs/53251058616) | 2027-01-02T04:56:59Z | `412608352` | Checks and release | cancelled | [log](53251058616.log.gz) · [jobs](53251058616.json.gz) |
| [53251763896](https://github.com/link-foundation/universal-translator/actions/runs/53251763896) | 2027-01-02T05:04:00Z | `df6f8ebb1` | Checks and release | cancelled | [jobs](53251763896.json.gz) · no log returned |
| [53252303917](https://github.com/link-foundation/universal-translator/actions/runs/53252303917) | 2027-01-02T05:09:19Z | `b77795256` | Checks and release | cancelled | [jobs](53252303917.json.gz) · no log returned |
| [53254549133](https://github.com/link-foundation/universal-translator/actions/runs/53254549133) | 2027-01-02T05:31:28Z | `2d1805822` | Checks and release | cancelled | [jobs](53254549133.json.gz) · no log returned |
| [53255889889](https://github.com/link-foundation/universal-translator/actions/runs/53255889889) | 2027-01-02T05:45:12Z | `ad89b6ae4` | Checks and release | cancelled | [jobs](53255889889.json.gz) · no log returned |
| [53257378503](https://github.com/link-foundation/universal-translator/actions/runs/53257378503) | 2027-01-02T06:00:38Z | `2c64788dd` | Checks and release | cancelled | [jobs](53257378503.json.gz) · no log returned |
| [53260308328](https://github.com/link-foundation/universal-translator/actions/runs/53260308328) | 2027-01-02T06:29:19Z | `3aac93fe0` | Checks and release | cancelled | [jobs](53260308328.json.gz) · no log returned |
| [53261246925](https://github.com/link-foundation/universal-translator/actions/runs/53261246925) | 2027-01-02T06:38:27Z | `a6fe2c19a` | Checks and release | failure | [log](53261246925.log.gz) · [jobs](53261246925.json.gz) |
| [53261259656](https://github.com/link-foundation/universal-translator/actions/runs/53261259656) | 2027-01-02T06:38:35Z | `a6fe2c19a` | Checks and release | success | [log](53261259656.log.gz) · [jobs](53261259656.json.gz) |
| [53276717097](https://github.com/link-foundation/universal-translator/actions/runs/53276717097) | 2027-01-02T09:11:41Z | `859797419` | Checks and release | cancelled | [log](53276717097.log.gz) · [jobs](53276717097.json.gz) |
| [53277378632](https://github.com/link-foundation/universal-translator/actions/runs/53277378632) | 2027-01-02T09:17:56Z | `e229fdcb7` | Checks and release | failure | [log](53277378632.log.gz) · [jobs](53277378632.json.gz) |
| [53277379206](https://github.com/link-foundation/universal-translator/actions/runs/53277379206) | 2027-01-02T09:17:56Z | `e229fdcb7` | Checks and release | failure | [log](53277379206.log.gz) · [jobs](53277379206.json.gz) |
| [53278715835](https://github.com/link-foundation/universal-translator/actions/runs/53278715835) | 2027-01-02T09:30:47Z | `6be24b1be` | Checks and release | cancelled | [log](53278715835.log.gz) · [jobs](53278715835.json.gz) |
| [53278717449](https://github.com/link-foundation/universal-translator/actions/runs/53278717449) | 2027-01-02T09:30:48Z | `6be24b1be` | Checks and release | failure | [log](53278717449.log.gz) · [jobs](53278717449.json.gz) |
| [53280030553](https://github.com/link-foundation/universal-translator/actions/runs/53280030553) | 2027-01-02T09:43:30Z | `bebe3242a` | Checks and release | failure | [log](53280030553.log.gz) · [jobs](53280030553.json.gz) |
| [53280031300](https://github.com/link-foundation/universal-translator/actions/runs/53280031300) | 2027-01-02T09:43:31Z | `bebe3242a` | Checks and release | cancelled | [log](53280031300.log.gz) · [jobs](53280031300.json.gz) |
| [53281372394](https://github.com/link-foundation/universal-translator/actions/runs/53281372394) | 2027-01-02T09:56:46Z | `2a100c463` | Checks and release | failure | [log](53281372394.log.gz) · [jobs](53281372394.json.gz) |
| [53281373190](https://github.com/link-foundation/universal-translator/actions/runs/53281373190) | 2027-01-02T09:56:47Z | `2a100c463` | Checks and release | cancelled | [log](53281373190.log.gz) · [jobs](53281373190.json.gz) |
| [53283899168](https://github.com/link-foundation/universal-translator/actions/runs/53283899168) | 2027-01-02T10:20:46Z | `28c5e8ec8` | Checks and release | cancelled | [log](53283899168.log.gz) · [jobs](53283899168.json.gz) |
| [53284970290](https://github.com/link-foundation/universal-translator/actions/runs/53284970290) | 2027-01-02T10:30:59Z | `080514125` | Checks and release | cancelled | [log](53284970290.log.gz) · [jobs](53284970290.json.gz) |
