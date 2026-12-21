import assert from 'node:assert/strict';
import { display, roots, rows } from './matrix-output.mjs';

// Each row has mass, position (x,y,z) and velocity (vx,vy,vz). G = 1.
// Include a rotating equilateral triangle and a non-planar initial velocity.
const cases = [
  [
    [1, 1, 0, 0, 0, 0.7598356856515925, 0],
    [
      1, -0.5, 0.8660254037844386, 0, -0.6580370064762462, -0.37991784282579627,
      0,
    ],
    [
      1, -0.5, -0.8660254037844386, 0, 0.6580370064762462, -0.37991784282579627,
      0,
    ],
  ],
  [
    [2, -1, 0.2, 0, 0, 0.1, 0.25],
    [0.75, 0.5, 1.4, -0.4, -0.5, 0, 0],
    [1.25, 0.8, -1, 0.5, 0.3, -0.16, -0.4],
  ],
];

// Independent position-only difference equation. Centered differences
// give the full-step velocities of the velocity Verlet scheme.
function orbit(bodies, steps) {
  const dt = 0.005;
  const weighted = (values) =>
    [0, 1, 2].map((axis) =>
      bodies.reduce((sum, [m], i) => sum + m * values[i][axis], 0)
    );
  const combine = (p, q, scale) =>
    p.map((a, i) => a.map((v, k) => v + scale * q[i][k]));
  const field = (p) =>
    p.map((a, i) =>
      a.map((v, k) =>
        bodies.reduce((sum, [m], j) => {
          if (i === j) {
            return sum;
          }
          const r = Math.hypot(...a.map((value, dim) => p[j][dim] - value));
          return sum + (m * (p[j][k] - v)) / r ** 3;
        }, 0)
      )
    );
  const start = bodies.map((b) => b.slice(1, 4));
  const velocity = bodies.map((b) => b.slice(4));
  const momentum = weighted(velocity);
  const initialMoment = weighted(start);
  let prev = start;
  let p = combine(combine(start, velocity, dt), field(start), dt ** 2 / 2);
  const samples = [];
  for (let step = 1; step <= steps; step++) {
    const next = combine(
      combine(combine(p, p, 1), prev, -1),
      field(p),
      dt ** 2
    );
    const v = combine(next, prev, -1).map((a) => a.map((x) => x / (2 * dt)));
    if (bodies === cases[0]) {
      // The exact circular orbit has angular speed 3^(-1/4).
      const angle = step * dt * 3 ** -0.25;
      assert(Math.abs(p[0][0] - Math.cos(angle)) < 1e-6);
      assert(Math.abs(p[0][1] - Math.sin(angle)) < 1e-6);
    }
    const currentMomentum = weighted(v);
    for (const [k, x] of weighted(p).entries()) {
      assert(Math.abs(x - initialMoment[k] - step * dt * momentum[k]) < 1e-10);
      assert(Math.abs(currentMomentum[k] - momentum[k]) < 1e-10);
    }
    samples.push(
      [...p.flat(), ...v.flat()].map((value) =>
        Math.abs(value) < 0.000005 ? 0 : value
      )
    );
    prev = p;
    p = next;
  }
  return rows(samples);
}

export const nBody = {
  pageid: 10095,
  revision: 420860,
  name: 'simulate',
  realLists: true,
  inputs: cases.map((bodies) => [bodies.flat(), 24]),
  expected: cases.map((bodies) => orbit(bodies, 24)),
  javascript: `${display.javascript}

${roots.javascript}

function simulate(initial, steps) {
    const x = new Array(9).fill(0.0);
    const v = new Array(9).fill(0.0);
    const logbook = new Array(18*steps).fill(0.0);
    for (let i=0; i<3; i++) {
        for (let d=0; d<3; d++) {
            x[3*i+d] = initial[7*i+1+d];
            v[3*i+d] = initial[7*i+4+d];
        }
    }
    for (let t=0; t<steps; t++) {
        for (let phase=0; phase<2; phase++) {
            for (let a=0; a<3; a++) {
                for (let b=a+1; b<3; b++) {
                    let square = 0.0;
                    for (let k=0; k<3; k++) {
                        const diff = x[b*3+k]-x[a*3+k];
                        square += diff*diff;
                    }
                    const scale = 0.0025/(square*root(square));
                    for (let k=0; k<3; k++) {
                        const jump = scale*(x[b*3+k]-x[a*3+k]);
                        v[a*3+k] += initial[b*7]*jump;
                        v[b*3+k] -= initial[a*7]*jump;
                    }
                }
            }
            if (phase === 0) {
                for (let k=0; k<9; k++) x[k] += 0.005*v[k];
            }
        }
        for (let k=0; k<9; k++) {
            logbook[t*18+k] = x[k];
            logbook[t*18+9+k] = v[k];
        }
    }
    return display(logbook,18);
}`,
  python: `${display.python}

${roots.python}

def simulate(data, periods):
    pos = [0.0]*9
    speed = [0.0]*9
    result = [0.0]*(periods*18)
    for n in range(3):
        for axis in range(3):
            pos[3*n+axis] = data[7*n+axis+1]
            speed[3*n+axis] = data[7*n+axis+4]
    for frame in range(periods):
        for half in range(2):
            if half == 1:
                for index in range(9):
                    pos[index] += speed[index]*0.005
            for i in range(3):
                for j in range(3):
                    if i != j:
                        r2 = 0.0
                        for axis in range(3):
                            gap = pos[3*j+axis] - pos[3*i+axis]
                            r2 += gap*gap
                        r = square_root(r2)
                        gain = 0.0025*data[7*j]/(r*r*r)
                        for axis in range(3):
                            speed[3*i+axis] += (pos[3*j+axis]-pos[3*i+axis])*gain
        for index in range(9):
            result[frame*18+index] = pos[index]
            result[frame*18+index+9] = speed[index]
    return display(result,18)`,
  go: `${display.go}

${roots.go}

func simulate(state []float64, count int) string {
    position := make([]float64,9)
    velocity := make([]float64,9)
    output := make([]float64,count*18)
    for i := 0; i < 3; i++ {
        for k := 0; k < 3; k++ {
            position[3*i+k] = state[7*i+k+1]
            velocity[3*i+k] = state[7*i+k+4]
        }
    }
    for tick := 0; tick <= count; tick++ {
        acc := make([]float64,9)
        for i := 0; i < 3; i++ {
            for j := 0; j < i; j++ {
                dx := position[j*3]-position[i*3]
                dy := position[j*3+1]-position[i*3+1]
                dz := position[j*3+2]-position[i*3+2]
                norm := dx*dx+dy*dy+dz*dz
                factor := 1.0/(sqrt(norm)*norm)
                for k := 0; k < 3; k++ {
                    force := factor*(position[j*3+k]-position[i*3+k])
                    acc[i*3+k] += force*state[j*7]
                    acc[j*3+k] -= force*state[i*7]
                }
            }
        }
        for u := 0; u < 9; u++ {
            if tick > 0 {
                velocity[u] += 0.0025*acc[u]
                output[(tick-1)*18+u] = position[u]
                output[(tick-1)*18+u+9] = velocity[u]
            }
            if tick < count {
                velocity[u] += 0.0025*acc[u]
                position[u] += 0.005*velocity[u]
            }
        }
    }
    return display(output,18)
}`,
  rust: `${display.rust}

${roots.rust}

fn simulate(bodies: Vec<f64>, frames: i64) -> String {
    let mut p = vec![0.0; 9];
    let mut v = vec![0.0; 9];
    let mut samples = vec![0.0; (frames*18) as usize];
    for body in 0..3 {
        for axis in 0..3 {
            p[body*3+axis] = bodies[body*7+1+axis];
            v[body*3+axis] = bodies[body*7+4+axis];
        }
    }
    for step in 0..frames {
        for pass in 0..2 {
            for target in 0..3 {
                for other in 0..3 {
                    if other != target {
                        let mut norm = 0.0;
                        for dim in 0..3 {
                            let delta = p[other*3+dim]-p[target*3+dim];
                            norm += delta*delta;
                        }
                        let weight = bodies[7*other]/(norm*positive_root(norm));
                        for dim in 0..3 {
                            let pull = (p[other*3+dim]-p[target*3+dim])*weight;
                            v[target*3+dim] += pull*0.0025;
                        }
                    }
                }
            }
            if pass == 0 {
                for index in 0..9 {
                    p[index] += 0.005*v[index];
                }
            }
        }
        let base = (step*18) as usize;
        for offset in 0..9 {
            samples[base+offset] = p[offset];
            samples[base+9+offset] = v[offset];
        }
    }
    return display(samples,18);
}`,
};
