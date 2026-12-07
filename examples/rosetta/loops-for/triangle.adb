with Ada.Text_IO; use Ada.Text_IO;

procedure Main is
begin
    for Length in 1 .. 5 loop
        for Position in 1 .. Length loop
            Put ("*");
        end loop;
        New_Line;
    end loop;
end Main;
