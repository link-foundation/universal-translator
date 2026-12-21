import { waves } from './haversine.mjs';
import { fixedDisplay } from './matrix-output.mjs';

const six = fixedDisplay(6);
const samples = [
  [1943, 3, 9, 1972, 7, 11],
  [2000, 2, 29, 2000, 2, 29],
  [2000, 2, 28, 2000, 3, 1],
  [1900, 2, 28, 1900, 3, 1],
  [1999, 12, 31, 2000, 1, 7],
  [2011, 12, 23, 2012, 1, 6],
  [2030, 9, 14, 2030, 10, 5],
  [2023, 1, 31, 2023, 2, 23],
  [2024, 2, 2, 2024, 3, 6],
  [1680, 5, 13, 2080, 5, 13],
];
function reference([y, m, d, u, v, w]) {
  const count = (Date.UTC(u, v - 1, w) - Date.UTC(y, m - 1, d)) / 86400000;
  return [23, 28, 33]
    .map((period) => {
      const value = Math.sin((2 * Math.PI * (count % period)) / period);
      return Math.abs(value) < 1e-12 ? '0.000000' : value.toFixed(6);
    })
    .join(' ');
}

// The task describes a historical pseudoscience. Compute only the three
// mathematical cycles. Dates use the proleptic Gregorian calendar.
export const biorhythms = {
  pageid: 13030,
  revision: 419291,
  inputs: samples,
  name: 'cycles',
  expected: samples.map(reference),
  javascript: `${six.javascript}
${waves.javascript}
function daynumber(year, month, day) {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  return 365*y+Math.floor(y/4)-Math.floor(y/100)+Math.floor(y/400)+Math.floor((153*(m-3)+2)/5)+day;
}
function phase(age, period) {
  const k = age % period;
  let numerator = 0.0;
  let length = 0.0;
  for (let i=0; i<period; i++) {
    if (i<k) numerator+=1.0;
    length+=1.0;
  }
  if (numerator*2.0 > length) numerator -= length;
  return wave(6.283185307179586*numerator/length);
}
function cycles(y,m,d,u,v,w) {
  const age=daynumber(u,v,w)-daynumber(y,m,d);
  return display([phase(age,23), phase(age,28), phase(age,33)],3);
}`,
  python: `${six.python}
${waves.python}
def count_days(y,m,d):
    prior = y - 1
    total = prior*365 + prior//4 - prior//100 + prior//400
    lengths = [31,28,31,30,31,30,31,31,30,31,30,31]
    if y%4 == 0 and (y%100 != 0 or y%400 == 0):
        lengths[1] = 29
    for i in range(0,m-1):
        total += lengths[i]
    return total + d

def cycle(day,period):
    point = 0.0
    size = 0.0
    remainder = day % period
    for i in range(0,period):
        size += 1.0
        if i < remainder:
            point += 1.0
    if point*2.0 > size:
        point -= size
    return sine(point*6.283185307179586/size)

def cycles(by,bm,bd,ty,tm,td):
    elapsed = count_days(ty,tm,td)-count_days(by,bm,bd)
    return display([cycle(elapsed,23),cycle(elapsed,28),cycle(elapsed,33)],3)`,
  go: `${six.go}
${waves.go}
func serial(y int, m int, d int) int {
    year := y
    month := m - 3
    if month < 0 {
        year -= 1
        month += 12
    }
    return year*365 + year/4 - year/100 + year/400 + (153*month+2)/5 + d
}
func amplitude(days int, period int) float64 {
    residue := days % period
    position := 0.0
    length := 0.0
    for j := 0; j < period; j++ {
        if j < residue {
            position += 1.0
        }
        length += 1.0
    }
    if position > length*0.5 {
        position -= length
    }
    return wave(6.283185307179586*position/length)
}
func cycles(y int, m int, d int, a int, b int, c int) string {
    days := serial(a,b,c)-serial(y,m,d)
    return display([]float64{amplitude(days,23),amplitude(days,28),amplitude(days,33)},3)
}`,
  rust: `${six.rust}
${waves.rust}
fn ordinal(year: i64, month: i64, day: i64) -> i64 {
    let y = year - 1;
    let mut total = 365*y + y/4 - y/100 + y/400 + day;
    let days = vec![31,28,31,30,31,30,31,31,30,31,30,31];
    for i in 0..month-1 {
        total += days[i as usize];
    }
    if month > 2 && year % 4 == 0 && (year % 100 != 0 || year % 400 == 0) {
        total += 1;
    }
    return total;
}
fn level(day: i64, period: i64) -> f64 {
    let k = day % period;
    let mut length = 0.0;
    let mut pos = 0.0;
    for i in 0..period {
        length += 1.0;
        if i < k { pos += 1.0; }
    }
    if pos*2.0 > length { pos -= length; }
    return wave(pos*6.283185307179586/length);
}
fn cycles(y: i64, m: i64, d: i64, u: i64, v: i64, w: i64) -> String {
    let day = ordinal(u,v,w)-ordinal(y,m,d);
    return display(vec![level(day,23),level(day,28),level(day,33)],3);
}`,
};
