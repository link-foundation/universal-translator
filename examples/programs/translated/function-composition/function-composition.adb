with Ada.Text_IO; use Ada.Text_IO;
with System.Pool_Local;

procedure Main is
    package Long_IO is new Integer_IO (Long_Long_Integer); use Long_IO;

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
    pragma Unreferenced (ut_fn_box, ut_fn_value);

    function ut_fn_eval0 (ut_fn_env : ut_fn; Value : Long_Long_Integer) return Long_Long_Integer is
    begin
        return ut_fn_apply (ut_fn_at (ut_fn_env, 1), ut_fn_apply (ut_fn_at (ut_fn_env, 0), Value));
    end ut_fn_eval0;

    function Square (Value : Long_Long_Integer) return Long_Long_Integer is
    begin
        return Value * Value;
    end Square;

    function Add_One (Value : Long_Long_Integer) return Long_Long_Integer is
    begin
        return Value + 1;
    end Add_One;

    function Compose (Outer : ut_fn; Inner : ut_fn) return ut_fn is
    begin
        return ut_fn_bind (ut_fn_eval0'Access, ut_fn_cons (Inner, ut_fn_cons (Outer, ut_fn_nil)));
    end Compose;

    Square_After_Add : ut_fn;
    Add_After_Square : ut_fn;

begin
    Square_After_Add := Compose (ut_fn_named (Square'Access), ut_fn_named (Add_One'Access));
    Add_After_Square := Compose (ut_fn_named (Add_One'Access), ut_fn_named (Square'Access));
    Put (ut_fn_apply (Square_After_Add, 4), 0); New_Line;
    Put (ut_fn_apply (Add_After_Square, 4), 0); New_Line;
    Put (ut_fn_apply (Compose (Square_After_Add, Add_After_Square), 2), 0); New_Line;
end Main;
