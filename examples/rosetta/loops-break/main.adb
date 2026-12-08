with Ada.Text_IO; use Ada.Text_IO;
with Ada.Numerics.Discrete_Random;

procedure Main is
    package Long_IO is new Integer_IO (Long_Long_Integer); use Long_IO;

    -- Universal Translator bounded random operation: ut_random_below2
    package ut_random_below2_Rng is new Ada.Numerics.Discrete_Random (Long_Long_Integer);
    #if UT_REPLAY_RANDOM then
    pragma Unreferenced (ut_random_below2_Rng);
    function ut_random_below2 (Limit : Long_Long_Integer) return Long_Long_Integer
        with Import, Convention => C, External_Name => "ut_host_random_below";
    #else
    ut_random_below2_State : ut_random_below2_Rng.Generator;
    ut_random_below2_Seeded : Boolean := False;
    function ut_random_below2 (Limit : Long_Long_Integer) return Long_Long_Integer is
    begin
        if Limit < 1 or else Limit > 2147483647 then
            raise Constraint_Error with "invalid bounded random draw";
        end if;
        if not ut_random_below2_Seeded then
            ut_random_below2_Rng.Reset (ut_random_below2_State);
            ut_random_below2_Seeded := True;
        end if;
        return ut_random_below2_Rng.Random (ut_random_below2_State, 0, Limit - 1);
    end ut_random_below2;
    #end if;

    Chosen, Other : Long_Long_Integer;
begin
    while True loop
        Chosen := ut_random_below2 (20);
        Put (Chosen, 0); New_Line;
        exit when Chosen = 10;
        Other := ut_random_below2 (20);
        Put (Other, 0); New_Line;
    end loop;
end Main;
