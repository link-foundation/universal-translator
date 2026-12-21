program Main;

{ Immutable unary integer closures. }
type
    ut_fn = SizeInt;
    ut_fn_plain = function(x: Int64): Int64;
    ut_fn_eval = function(env: ut_fn; x: Int64): Int64;
    ut_fn_node = record
        plain: ut_fn_plain;
        eval: ut_fn_eval;
        head, tail: ut_fn;
        scalar: Int64;
    end;
const ut_fn_nil = 0;
var
    ut_fn_nodes: array of ut_fn_node;
    ut_fn_count: SizeInt;

function ut_fn_new: ut_fn;
begin
    if ut_fn_count = System.Length(ut_fn_nodes) then
        System.SetLength(ut_fn_nodes, 2 * ut_fn_count + 16);
    Inc(ut_fn_count);
    Exit(ut_fn_count);
end;

function ut_fn_named(f: ut_fn_plain): ut_fn;
var id: ut_fn;
begin
    id := ut_fn_new;
    ut_fn_nodes[id - 1].plain := f;
    Exit(id);
end;

function ut_fn_bind(f: ut_fn_eval; env: ut_fn): ut_fn;
var id: ut_fn;
begin
    id := ut_fn_new;
    ut_fn_nodes[id - 1].eval := f;
    ut_fn_nodes[id - 1].tail := env;
    Exit(id);
end;

function ut_fn_cons(head, tail: ut_fn): ut_fn;
var id: ut_fn;
begin
    id := ut_fn_new;
    ut_fn_nodes[id - 1].head := head;
    ut_fn_nodes[id - 1].tail := tail;
    Exit(id);
end;

function ut_fn_box(x: Int64): ut_fn;
var id: ut_fn;
begin
    id := ut_fn_new;
    ut_fn_nodes[id - 1].scalar := x;
    Exit(id);
end;

function ut_fn_at(env: ut_fn; index: Int64): ut_fn;
var cursor: ut_fn;
begin
    cursor := ut_fn_nodes[env - 1].tail;
    while index > 0 do
    begin
        cursor := ut_fn_nodes[cursor - 1].tail;
        Dec(index);
    end;
    Exit(ut_fn_nodes[cursor - 1].head);
end;

function ut_fn_value(env: ut_fn; index: Int64): Int64;
begin
    Exit(ut_fn_nodes[ut_fn_at(env, index) - 1].scalar);
end;

function ut_fn_apply(f: ut_fn; x: Int64): Int64;
var callable: ut_fn_node;
begin
    callable := ut_fn_nodes[f - 1];
    if Assigned(callable.plain) then Exit(callable.plain(x));
    Exit(callable.eval(f, x));
end;

function ut_fn_eval0(ut_fn_env: ut_fn; Value: Int64): Int64;
begin
    Exit(Value + ut_fn_value(ut_fn_env, 0) * ut_fn_value(ut_fn_env, 1));
end;

function MakeAdder(Offset: Int64): ut_fn;
var
    Scale: Int64;
    Add: ut_fn;
begin
    Scale := 2;
    Add := ut_fn_bind(@ut_fn_eval0, ut_fn_cons(ut_fn_box(Offset), ut_fn_cons(ut_fn_box(Scale), ut_fn_nil)));
    Exit(Add);
end;

var
    AddSix: ut_fn;
    AddTen: ut_fn;

begin
    AddSix := MakeAdder(3);
    AddTen := MakeAdder(5);
    WriteLn(ut_fn_apply(AddSix, 10));
    WriteLn(ut_fn_apply(AddTen, 10));
    WriteLn(ut_fn_apply(AddSix, 20));
end.
