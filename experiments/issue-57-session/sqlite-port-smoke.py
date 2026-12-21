"""Offline type and syntax smoke test for the SQLite modules in a small container.

This exercises the actual planners and SQL readers and writers. It supplies
a tiny token cursor for just these ASCII examples. This cannot check the real
lexer, name adaptation, type inference or cross-language semantic equality.
Those are covered by rust/tests/ontology.rs and the native runner.
"""
from pathlib import Path
import json
import re
import subprocess
import tempfile

root = Path(__file__).resolve().parents[2]
src = root / 'rust/src'


def module(name):
    return f'#[path="{src}/{name}.rs"] pub mod {name.split("/")[-1]};\n'


def excerpt(file, start, end):
    s = (src / file).read_text()
    i = s.index(start)
    return s[i:s.index(end, i)]


tree = (src / 'meta/tree.rs').read_text()
tree = tree[:tree.index('/// Read a typed node')] + tree[tree.index('impl From<Node>'):]
flow = (src / 'meta/sqlite_flow.rs').read_text()
flow = (flow[flow.index('use std::'):flow.index('fn fail(')] +
        flow[flow.index('#[derive(Default)]\nstruct Bindings'):flow.index('// Rebuilding the transitions')] + '}')
source = '''#![allow(dead_code, unused_imports)]
mod source_origins { #[derive(Clone, Debug)] pub struct SourceOrigin; }
mod meta {
    pub mod tree {
''' + tree + '''
    }
    pub use tree::*;
    #[derive(Debug)] pub struct GrammarError;
    impl GrammarError { pub fn syntax(_: &str, _:usize) -> Self {Self} }
    pub mod sqlite_recurrence { use super::Node;
''' + excerpt('meta/sqlite_recurrence.rs','pub(crate) fn closed_main','// Each query reads') + '''
    }
    pub mod sqlite_flow {
        use super::{Node,block};
''' + flow + '''
    }
''' + module("meta/sqlite_stream") + module("meta/sqlite_files") + '''
}
mod formal {
    pub mod lexer {
        #[derive(PartialEq, Copy, Clone)]
        pub enum TokenType {Text, Number, Name, Newline, End, Directive}
    }
    pub mod sqlite_recurrence {
        #[derive(Default)]
        pub struct SqliteQueries {pub file_items:Option<usize>,pub flow_items:Option<usize>}
    }
    pub mod parser {
        use crate::meta::{GrammarError,Node};
        use super::lexer::TokenType;
        use super::sqlite_recurrence::SqliteQueries;
        pub type Parsed<T=Node> = Result<T,GrammarError>;
        #[derive(Default)]
        pub struct Parser {pub tokens:Vec<(TokenType,String)>,pub i:usize, pub state:SqliteQueries}
        impl Parser {
            pub fn state<T:'static>(&mut self)-> &mut SqliteQueries {let _ = std::any::TypeId::of::<T>();&mut self.state}
            pub fn value(&self, n:usize)-> &str {&self.tokens[self.i+n].1}
            pub fn kind(&self, n:usize)-> TokenType {self.tokens[self.i+n].0}
            pub fn next_value(&mut self)-> Parsed<String> {let s=self.value(0).to_string(); self.i+=1;Ok(s)}
            pub fn next(&mut self)-> Parsed<()> {self.i+=1;Ok(())}
            pub fn is(&self,s:&str)->bool {self.kind(0)==TokenType::Name && self.value(0).eq_ignore_ascii_case(s)}
            pub fn accept(&mut self,s:&str)->bool {if self.is(s){self.i+=1;true}else{false}}
            pub fn expect(&mut self,s:&str)->Parsed<()> {if self.accept(s){Ok(())}else{Err(GrammarError)}}
            pub fn expect_name(&mut self)->Parsed<String> {self.next_value()}
            pub fn skip_newlines(&mut self) {}
            pub fn skip_separators(&mut self) {}
        }
    }
''' + module("formal/sqlite_stream") + module("formal/sqlite_files") + '''
    pub fn exercise(s:&str, file:bool) {
        use crate::meta::{Node, block};
        use lexer::TokenType;
        let mut p=parser::Parser::default();
        for line in s.lines() {
            let (kind,value)=line.split_once(' ').unwrap();
            let ty=match kind {"s"=>TokenType::Text,"n"=>TokenType::Number,_=>TokenType::Name};
            p.tokens.push((ty,value.to_owned()));
        }
        p.tokens.push((TokenType::End,String::new()));
        if file {
            let nodes=sqlite_files::read(&mut p, "", "").unwrap();
            let program=Node::new("Program").with("main",block(nodes.node_list("statements")));
            println!("{}",sqlite_files::write(&crate::meta::sqlite_files::plan(&program).unwrap(),"",""));
        } else {
            let nodes=sqlite_stream::read(&mut p).unwrap();
            let (functions,main):(Vec<_>,Vec<_>)=nodes.node_list("statements").into_iter().partition(|v| v.is("Function"));
            let program=Node::new("Program").with("main",block(main)).with("functions",functions);
            println!("{}",sqlite_stream::write(&crate::meta::sqlite_stream::plan(&program).unwrap()));
        }
        assert!(p.kind(0)==TokenType::End);
    }
}
fn main(){
    formal::exercise(&std::io::read_to_string(std::io::stdin()).unwrap(), std::env::args().len()>1);
}
'''

with tempfile.TemporaryDirectory() as tmp:
    exe = str(Path(tmp) / 'probe')
    subprocess.run(['clippy-driver', '--edition=2024', '-Dwarnings', '-', '-o', exe],
                   input=source, text=True, check=True)
    for page in [16, 469, 1541]:
        sql = json.loads((root / f'examples/rosetta/{page}.json').read_text())['sources']['sql']
        tokens = re.findall(r"'[^']*'|\w+|<>|<=|>=|\S", sql)
        raw = '\n'.join('s '+v[1:-1] if v.startswith("'") else
                        ('n ' if v.isdigit() else 'w ')+v for v in tokens)
        result = subprocess.run([exe] + (['file'] if page == 16 else []),
                                input=raw, text=True, check=True, capture_output=True)
        assert sql.split() == result.stdout.replace(", readfile",",readfile").split(), page
        print('Reconstructed independent SQL through Rust modules',page)

