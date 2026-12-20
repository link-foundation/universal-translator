import { select, lookup } from './packed.mjs';
import { indent } from './primes.mjs';

// Each decimal place holds one resource. The total quantities 6,5,7,6
// keep all feasible component sums below ten, with no carry.
const allocated = [1221, 1033, 1210];
const maximum = [3322, 1234, 1350];
const needs = maximum.map((value, i) => value - allocated[i]);
export const banker = {
  pageid: 9301,
  revision: 420791,
  expected: [1, 1, 0, 0],
  // Try the initial state, then provisionally grant one B to each
  // process in isolation. All three are allowed to request it.
  js: `for (let request = 0; request <= 3; request++) {
  let available = 3112;
  if (request > 0) {
    available -= 100;
  }
  let completed = 0;
  let previous = 0 - 1;
  while (completed !== previous) {
    previous = completed;
    let place = 1;
    for (let index = 0; index < 3; index++) {
      if (Math.trunc(completed / place) % 10 === 0) {
        let packed = 0;
${indent(select('index', needs), 4)}
        let need = packed;
${indent(select('index', allocated), 4)}
        let held = packed;
        if (index + 1 === request) {
          held += 100;
          need -= 100;
        }
        let free = available;
        let feasible = 1;
        while (need > 0) {
          if (need % 10 > free % 10) {
            feasible = 0;
          }
          need = Math.trunc(need / 10);
          free = Math.trunc(free / 10);
        }
        if (feasible === 1) {
          completed += place;
          available += held;
        }
      }
      place *= 10;
    }
  }
  let safe = 0;
  if (completed === 111) {
    safe = 1;
  }
  console.log(safe);
}`,
  // Enumerate all finishing orders. A process can finish if its
  // allocation plus currently free resources covers its maximum.
  python: `request = 0
while request <= 3:
    safe = 0
    trial = 0
    while trial < 6:
${indent(lookup('trial', [123, 132, 213, 231, 312, 321]), 2)}
        order = packed
        free = 3112
        if request > 0:
            free = free - 100
        valid = 1
        while order > 0:
            process = order % 10
            order = order // 10
            index = process - 1
${indent(lookup('index', allocated), 3)}
            free = free + packed
            if process == request:
                free = free + 100
${indent(lookup('index', maximum), 3)}
            remaining = free
            while packed > 0:
                resources = remaining % 10
                required = packed % 10
                if resources < required:
                    valid = 0
                remaining = remaining // 10
                packed = packed // 10
        if valid == 1:
            safe = 1
        trial = trial + 1
    print(safe)
    request = request + 1`,
};
