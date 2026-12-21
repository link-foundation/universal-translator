with Ada.Text_IO; use Ada.Text_IO;
with System.Pool_Local;

procedure Main is
    package Long_IO is new Integer_IO (Long_Long_Integer); use Long_IO;

    type Integer_Array is array (Long_Long_Integer range <>) of Long_Long_Integer;

    -- Immutable unary integer closures.
    ut_fn_pool : System.Pool_Local.Unbounded_Reclaim_Pool;
    type ut_fn_node;
    type ut_fn is access ut_fn_node;
    for ut_fn'Storage_Pool use ut_fn_pool;
    ut_fn_nil : constant ut_fn := null;
    type ut_fn_plain is access function (x : Long_Long_Integer) return Long_Long_Integer;
    type ut_fn_eval is access function (env : ut_fn; x : Long_Long_Integer) return Long_Long_Integer;
    type ut_fn_node is record
        plain : ut_fn_plain;
        eval : ut_fn_eval;
        head, tail : ut_fn;
        scalar : Long_Long_Integer;
    end record;

    function ut_fn_named (f : ut_fn_plain) return ut_fn is
        (new ut_fn_node'(f, null, null, null, 0));
    function ut_fn_bind (f : ut_fn_eval; env : ut_fn) return ut_fn is
        (new ut_fn_node'(null, f, null, env, 0));
    function ut_fn_cons (head, tail : ut_fn) return ut_fn is
        (new ut_fn_node'(null, null, head, tail, 0));
    function ut_fn_box (x : Long_Long_Integer) return ut_fn is
        (new ut_fn_node'(null, null, null, null, x));

    function ut_fn_at (env : ut_fn; index : Long_Long_Integer) return ut_fn is
        cursor : ut_fn := env.tail;
    begin
        for i in 1 .. index loop
            cursor := cursor.tail;
        end loop;
        return cursor.head;
    end ut_fn_at;

    function ut_fn_value (env : ut_fn; index : Long_Long_Integer) return Long_Long_Integer is
        (ut_fn_at (env, index).scalar);
    function ut_fn_apply (f : ut_fn; x : Long_Long_Integer) return Long_Long_Integer is
        (if f.plain /= null then f.plain (x) else f.eval (f, x));
    pragma Unreferenced (ut_fn_named, ut_fn_cons, ut_fn_box, ut_fn_value);

    function ut_fn_eval0 (ut_fn_env : ut_fn; Value : Long_Long_Integer) return Long_Long_Integer is
        pragma Unreferenced (ut_fn_env);
    begin
        return Value * 3;
    end ut_fn_eval0;

    procedure Apply_To_Each (Callback : ut_fn) is
        Value : Long_Long_Integer;
    begin
        declare
            Values : constant Integer_Array (0 .. 2) := [1, 2, 3];
        begin
            for Index in Long_Long_Integer range 0 .. Values'Length - 1 loop
                Value := Values (Index);
                Put (ut_fn_apply (Callback, Value), 0); New_Line;
            end loop;
        end;
    end Apply_To_Each;

begin
    Apply_To_Each (ut_fn_bind (ut_fn_eval0'Access, ut_fn_nil));
end Main;
