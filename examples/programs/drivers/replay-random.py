import json
import os
import random
import runpy
import sys

program, fixture, args = sys.argv[1], json.loads(sys.argv[2]), sys.argv[3:]
draws = fixture["values"]
position = 0


def randrange(bound):
    global position
    if position >= len(draws):
        raise RuntimeError("random draw after fixture exhaustion")
    if bound != fixture["bound"]:
        raise RuntimeError("random draw bound differs from fixture")
    value = draws[position]
    position += 1
    return value


random.randrange = randrange
sys.argv = [program] + args
sys.path.insert(0, os.path.dirname(program))
runpy.run_path(program, run_name="__main__")
if position != len(draws):
    raise RuntimeError("program stopped with unused random draws")
