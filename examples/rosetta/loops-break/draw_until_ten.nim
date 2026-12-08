# Universal Translator bounded random operation: ut_random_below2
when defined(utReplayRandom):
    proc ut_random_below2_replay(limit: uint64): uint64 {.importc: "ut_host_random_below".}
else:
    import std/random as ut_random_below2_random
    var ut_random_below2_state = ut_random_below2_random.initRand()
proc ut_random_below2(limit: int): int =
    when defined(utReplayRandom):
        return int(ut_random_below2_replay(uint64(limit)))
    else:
        return ut_random_below2_random.rand(ut_random_below2_state, limit - 1)

while true:
    let candidate = ut_random_below2(20)
    echo candidate
    if candidate == 10:
        break
    echo ut_random_below2(20)
