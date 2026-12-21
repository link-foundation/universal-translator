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
    pragma Unreferenced (ut_fn_cons, ut_fn_box, ut_fn_value);

    function ut_fn_eval0 (ut_fn_env : ut_fn; Value : Long_Long_Integer) return Long_Long_Integer is
        pragma Unreferenced (ut_fn_env);
    begin
        return Value + 3;
    end ut_fn_eval0;

    function Double (Value : Long_Long_Integer) return Long_Long_Integer is
    begin
        return Value * 2;
    end Double;

    function Apply_Twice (Callback : ut_fn; Value : Long_Long_Integer) return Long_Long_Integer is
    begin
        return ut_fn_apply (Callback, ut_fn_apply (Callback, Value));
    end Apply_Twice;

    Operation : ut_fn;

begin
    Operation := ut_fn_named (Double'Access);
    Put (Apply_Twice (Operation, 7), 0); New_Line;
    Put (Apply_Twice (ut_fn_bind (ut_fn_eval0'Access, ut_fn_nil), 7), 0); New_Line;
end Main;
