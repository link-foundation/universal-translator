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
    Exit(ut_fn_apply(ut_fn_at(ut_fn_env, 1), ut_fn_apply(ut_fn_at(ut_fn_env, 0), Value)));
end;

function Square(Value: Int64): Int64;
begin
    Exit(Value * Value);
end;

function AddOne(Value: Int64): Int64;
begin
    Exit(Value + 1);
end;

function Compose(Outer: ut_fn; Inner: ut_fn): ut_fn;
begin
    Exit(ut_fn_bind(@ut_fn_eval0, ut_fn_cons(Inner, ut_fn_cons(Outer, ut_fn_nil))));
end;

var
    SquareAfterAdd: ut_fn;
    AddAfterSquare: ut_fn;

begin
    SquareAfterAdd := Compose(ut_fn_named(@Square), ut_fn_named(@AddOne));
    AddAfterSquare := Compose(ut_fn_named(@AddOne), ut_fn_named(@Square));
    WriteLn(ut_fn_apply(SquareAfterAdd, 4));
    WriteLn(ut_fn_apply(AddAfterSquare, 4));
    WriteLn(ut_fn_apply(Compose(SquareAfterAdd, AddAfterSquare), 2));
end.
