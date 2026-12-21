// Each instance owns an integer vector. A call updates that vector
// and yields its first element. The two factories in the powers example
// construct different state transitions with the same calling convention.
function factory(name, seed, step) {
  return {
    javascript: `function ${name}(options) {
    let saved = ${seed}(options);
    return () => {
        saved = ${step}(saved);
        return saved[0];
    };
}`,
    python: `def ${name}(options):
    saved = ${seed}(options)
    def advance():
        nonlocal saved
        saved = ${step}(saved)
        return saved[0]
    return advance`,
    go: `func ${name}(options []int) func() int {
    saved := ${seed}(options)
    return func() int {
        saved = ${step}(saved)
        return saved[0]
    }
}`,
    rust: `fn ${name}(options: Vec<i64>) -> impl FnMut() -> i64 {
    let mut saved = ${seed}(options);
    return move || -> i64 {
        saved = ${step}(saved.clone());
        return saved[0];
    };
}`,
  };
}

const primes = factory('primes', 'initialize', 'successor');

export const extensiblePrimes = {
  pageid: 10062,
  revision: 419317,
  name: 'observe',
  inputs: [
    [20, 100, 150, 7700, 8000, 10000],
    [4, 2, 7, 10, 20, 10],
    [1, 8, 10, 4, 4, 5],
  ],
  expected: [
    '2 3 5 7 11 13 17 19 23 29 31 37 41 43 47 53 59 61 67 71\n101 103 107 109 113 127 131 137 139 149\n30\n104729',
    '2 3 5 7\n2 3 5 7\n4\n29',
    '2\n\n0\n11',
  ],
  javascript: `function initialize(config) {
    return [config[0]];
}
function prime(n) {
    if (n < 2) return false;
    for (let d=2;d*d<=n;d++) {
        if (n%d === 0) return false;
    }
    return true;
}
function successor(previous) {
    let n=previous[0]+1;
    while (!prime(n)) n++;
    return [n];
}
${primes.javascript}
function observe(prefix, low, high, start, end, rank) {
    const origin = [1];
    const generate = primes(origin);
    let list="";
    let interval="";
    let count=0;
    let last=0;
    for (let i=1;i<=rank;i++) {
        const p=generate();
        if (i<=prefix) {
            if (i>1) list+=" ";
            list=\`\${list}\${p}\`;
        }
        if (p>=low && p<=high) {
            if (interval!=="") interval+=" ";
            interval=\`\${interval}\${p}\`;
        }
        if (p>=start && p<=end) count++;
        last=p;
    }
    return \`\${list}\\n\${interval}\\n\${count}\\n\${last}\`;
}`,
  python: `def initialize(args):
    return [args[0]]

def isprime(x):
    if x == 2:
        return True
    if x < 2 or x%2 == 0:
        return False
    divisor=3
    while divisor*divisor<=x:
        if x%divisor == 0:
            return False
        divisor += 2
    return True

def successor(saved):
    trial=saved[0]+1
    while not isprime(trial):
        trial+=1
    return [trial]

${primes.python}

def observe(first, a, b, c, d, length):
    config=[1]
    stream=primes(config)
    beginning=""
    selected=""
    matches=0
    final=0
    for pos in range(length):
        value=stream()
        if pos<first:
            if pos>0:
                beginning+=" "
            beginning=f"{beginning}{value}"
        if value>=a and value<=b:
            if selected!="":
                selected+=" "
            selected=f"{selected}{value}"
        if value>=c and value<=d:
            matches+=1
        final=value
    return f"{beginning}\\n{selected}\\n{matches}\\n{final}"`,
  go: `func initialize(settings []int) []int {
    return []int{settings[0]}
}
func composite(x int) bool {
    for k:=2; k<=x/k; k++ {
        if x%k == 0 {
            return true
        }
    }
    return x<2
}
func successor(prev []int) []int {
    candidate:=prev[0]+1
    for composite(candidate) {
        candidate++
    }
    return []int{candidate}
}
${primes.go}
func observe(num int, lo int, hi int, left int, right int, index int) string {
    start:=[]int{1}
    pull:=primes(start)
    first:=""
    between:=""
    hits:=0
    last:=0
    for t:=0;t<index;t++ {
        x:=pull()
        if t<num {
            if t!=0 {
                first+=" "
            }
            first=fmt.Sprintf("%v%v",first,x)
        }
        if lo<=x && x<=hi {
            if between!="" {
                between+=" "
            }
            between=fmt.Sprintf("%v%v",between,x)
        }
        if left<=x && x<=right {
            hits++
        }
        last=x
    }
    return fmt.Sprintf("%v\\n%v\\n%v\\n%v",first,between,hits,last)
}`,
  rust: `fn initialize(spec: Vec<i64>) -> Vec<i64> {
    return vec![spec[0]];
}
fn prime(value:i64) -> bool {
    let mut k=2;
    while k<=value/k {
        if value%k==0 { return false; }
        k+=1;
    }
    return value>=2;
}
fn successor(prior: Vec<i64>) -> Vec<i64> {
    let mut x=prior[0]+1;
    while !prime(x) {
        x+=1;
    }
    return vec![x];
}
${primes.rust}
fn observe(n:i64, a:i64, b:i64, c:i64, d:i64, wanted:i64) -> String {
    let initial=vec![1];
    let mut get=primes(initial);
    let mut top=String::from("");
    let mut middle=String::from("");
    let mut count=0;
    let mut answer=0;
    for i in 0..wanted {
        let v=get();
        if i<n {
            if i>0 { top+= " "; }
            top=format!("{}{}",top,v);
        }
        if v>=a && v<=b {
            if middle!="" { middle+=" "; }
            middle=format!("{}{}",middle,v);
        }
        if v>=c && v<=d {count+=1;}
        answer=v;
    }
    return format!("{}\\n{}\\n{}\\n{}",top,middle,count,answer);
}`,
};

// The filter saves the next base and the position in the excluded stream.
// Resume both generators there, consuming excluded values until they reach
// the candidate. Keep a larger exclusion for the following comparison.
const powers = factory('powers', 'origin', 'powerstep');
const filtered = factory('filtered', 'beginning', 'retain');

export const exponential = {
  pageid: 6296,
  revision: 419485,
  name: 'observe',
  inputs: [
    [2, 3, 20, 10],
    [2, 3, 0, 10],
    [3, 2, 0, 8],
    [4, 3, 0, 7],
  ],
  expected: [
    '529 576 625 676 784 841 900 961 1024 1089',
    '4 9 16 25 36 49 81 100 121 144',
    '8 27 125 216 343 512 1000 1331',
    '16 81 256 625 1296 2401 6561',
  ],
  javascript: `function origin(pair) {
    return [0,pair[0],pair[1]];
}
function powerstep(prior) {
    let result=1;
    for (let k=0;k<prior[1];k++) {
        result*=prior[2];
    }
    return [result,prior[1],prior[2]+1];
}
${powers.javascript}
function beginning(spec) {
    return [0,spec[0],spec[1],0,0];
}
function retain(state) {
    let i=state[3];
    let j=state[4];
    const a=[state[1],i];
    const b=[state[2],j];
    const produce=powers(a);
    const remove=powers(b);
    const first=remove();
    let blocked=first;
    let value=-1;
    while (value<0) {
        const x=produce();
        i++;
        while (blocked<x) {
            const y=remove();
            blocked=y;
            j++;
        }
        if (blocked!==x) value=x;
    }
    return [value,state[1],state[2],i,j];
}
${filtered.javascript}
function observe(left,right,skip,count) {
    const pair=[left,right];
    const read=filtered(pair);
    let text="";
    for (let pos=0;pos<skip+count;pos++) {
        const number=read();
        if (pos>=skip) {
            if (pos>skip) text+=" ";
            text=\`\${text}\${number}\`;
        }
    }
    return text;
}`,
  python: `def origin(settings):
    return [0,settings[1],settings[0]]

def powerstep(v):
    total=1
    for t in range(v[2]):
        total*=v[1]
    return [total,v[1]+1,v[2]]

${powers.python}

def beginning(args):
    return [0,0,0,args[0],args[1]]

def retain(v):
    low=v[1]
    high=v[2]
    base=[v[3],low]
    other=[v[4],high]
    generate=powers(base)
    exclude=powers(other)
    first=exclude()
    block=first
    kept=-1
    while kept<0:
        item=generate()
        low+=1
        while block<item:
            candidate=exclude()
            high+=1
            block=candidate
        if block!=item:
            kept=item
    return [kept,low,high,v[3],v[4]]

${filtered.python}

def observe(m,n,drop,take):
    settings=[m,n]
    stream=filtered(settings)
    answer=""
    for i in range(drop+take):
        x=stream()
        if i>=drop:
            if answer!="":
                answer+=" "
            answer=f"{answer}{x}"
    return answer`,
  go: `func origin(opts []int) []int {
    return []int{0,opts[0],opts[1]}
}
func powerstep(last []int) []int {
    value:=1
    exponent:=last[1]
    base:=last[2]
    for k:=1;k<=exponent;k++ {
        value*=base
    }
    return []int{value,exponent,base+1}
}
${powers.go}
func beginning(pair []int) []int {
    return []int{0,pair[0],0,pair[1],0}
}
func retain(prev []int) []int {
    i:=prev[2]
    j:=prev[4]
    first:=[]int{prev[1],i}
    second:=[]int{prev[3],j}
    get:=powers(first)
    reject:=powers(second)
    start:=reject()
    barrier:=start
    result:=-1
    for result<0 {
        x:=get()
        i++
        for barrier<x {
            t:=reject()
            barrier=t
            j++
        }
        if barrier>x {
            result=x
        }
    }
    return []int{result,prev[1],i,prev[3],j}
}
${filtered.go}
func observe(m int,n int,drop int,take int) string {
    args:=[]int{m,n}
    advance:=filtered(args)
    out:=""
    for pos:=0;pos<drop+take;pos++ {
        item:=advance()
        if pos>=drop {
            if pos!=drop {
                out+=" "
            }
            out=fmt.Sprintf("%v%v",out,item)
        }
    }
    return out
}`,
  rust: `fn origin(args: Vec<i64>) -> Vec<i64> {
    return vec![0,args[1],args[0]];
}
fn powerstep(old: Vec<i64>) -> Vec<i64> {
    let mut x=1;
    let mut m=old[2];
    while m>0 {
        x*=old[1];
        m-=1;
    }
    return vec![x,old[1]+1,old[2]];
}
${powers.rust}
fn beginning(spec: Vec<i64>) -> Vec<i64> {
    return vec![0,0,spec[0],0,spec[1]];
}
fn retain(state: Vec<i64>) -> Vec<i64> {
    let mut next=state[1];
    let mut start=state[3];
    let left=vec![state[2],next];
    let right=vec![state[4],start];
    let mut primary=powers(left);
    let mut secondary=powers(right);
    let initial=secondary();
    let mut limit=initial;
    let mut found=-1;
    while found<0 {
        let v=primary();
        next+=1;
        while limit<v {
            let bound=secondary();
            start+=1;
            limit=bound;
        }
        if v<limit {
            found=v;
        }
    }
    return vec![found,next,state[2],start,state[4]];
}
${filtered.rust}
fn observe(a:i64,b:i64,skip:i64,take:i64) -> String {
    let options=vec![a,b];
    let mut pull=filtered(options);
    let mut result=String::from("");
    for index in 0..(skip+take) {
        let element=pull();
        if index>=skip {
            if index>skip {result+=" ";}
            result=format!("{}{}",result,element);
        }
    }
    return result;
}`,
};
