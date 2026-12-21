with Ada.Text_IO; use Ada.Text_IO;
with Ada.Numerics.Big_Numbers.Big_Integers;
with Ada.Strings.Fixed;
with GNAT.IO;

procedure Main is
    package Long_IO is new Integer_IO (Long_Long_Integer); use Long_IO;

    -- The shortest text that reads back as the same real.
    function Real_Text (Number : Long_Float) return String is
        package Big renames Ada.Numerics.Big_Numbers.Big_Integers;
        package Mantissas is new Big.Signed_Conversions (Long_Long_Integer);
        use type Big.Big_Integer;
        Sign : constant String :=
            (if Long_Float'Copy_Sign (1.0, Number) < 0.0 then "-" else "");
        Shift, Places : Natural;
        Power : Integer := 0;
        Mantissa, Scale, Value, Low, High, Down, Up, Rest : Big.Big_Integer;
        Step : Big.Big_Integer := 1;
        Pick : Big.Big_Integer := 0;
        Even, Down_Fits, Up_Fits : Boolean;
    begin
        if Number /= Number then
            return "NaN";
        elsif abs Number > Long_Float'Last then
            return Sign & "Infinity";
        elsif Number = 0.0 then
            return Sign & "0";
        end if;
        -- The real is Mantissa * 2 ** (Shift - 1074). A text reads back as it
        -- when it lies between Low and High, counted in quarters of that power
        -- of two and scaled to whole numbers with as many decimal places.
        Shift := Integer'Max (Long_Float'Exponent (Number) + 1021, 0);
        Mantissa :=
            Mantissas.To_Big_Integer
                (Long_Long_Integer (Long_Float'Scaling (abs Number, 1074 - Shift)));
        Places := Integer'Max (1076 - Shift, 0);
        Scale := (if Places = 0 then 2 ** (Shift - 1076) else 5 ** Places);
        Value := 4 * Mantissa * Scale;
        Low := 4 * Mantissa - 2;
        if Shift > 0 and then Mantissa = 2 ** 52 then
            Low := Low + 1;
        end if;
        Low := Low * Scale;
        High := (4 * Mantissa + 2) * Scale;
        Even := Mantissa mod 2 = 0;
        while Step <= High loop
            Step := Step * 10;
            Power := Power + 1;
        end loop;
        -- The fewest digits first: the multiple of the step below the real and
        -- the one above it, and of two that read back the nearer one.
        while Pick = 0 loop
            Step := Step / 10;
            Power := Power - 1;
            Down := Value / Step * Step;
            Up := Down + Step;
            Rest := 2 * (Value - Down);
            Down_Fits := (if Even then Down >= Low else Down > Low);
            Up_Fits := (if Even then Up <= High else Up < High);
            if Up_Fits
                and then
                    (not Down_Fits or else Rest > Step
                     or else (Rest = Step and then Down / Step mod 2 = 1))
            then
                Pick := Up;
            elsif Down_Fits then
                Pick := Down;
            end if;
        end loop;
        declare
            Shown : constant String :=
                Ada.Strings.Fixed.Trim (Big.To_String (Pick / Step), Ada.Strings.Left);
            Count : constant Natural := Shown'Length;
            Point : constant Integer := Count + Power - Places;
            Zeros : constant String (1 .. 21) := (others => '0');
        begin
            if Count <= Point and then Point <= 21 then
                return Sign & Shown & Zeros (1 .. Point - Count);
            elsif 0 < Point and then Point <= 21 then
                return Sign & Shown (1 .. Point) & '.' & Shown (Point + 1 .. Count);
            elsif -6 < Point and then Point <= 0 then
                return Sign & "0." & Zeros (1 .. -Point) & Shown;
            end if;
            return
                Sign & Shown (1 .. 1) & (if Count > 1 then "." else "")
                & Shown (2 .. Count) & (if Point < 1 then "e-" else "e+")
                & Ada.Strings.Fixed.Trim
                    (Integer'Image (abs (Point - 1)), Ada.Strings.Left);
        end;
    end Real_Text;

    -- A real in every place where a program prints one.
    function Half (Value : Long_Float) return Long_Float is
    begin
        return Value / 2.0;
    end Half;

    Whole : Long_Float;
    Ratio : Long_Float;
    Count : Long_Long_Integer;

begin
    Whole := -40.0;
    Ratio := 98.6;
    Count := 3;
    Put_Line (Real_Text (Ratio));
    Put_Line (Real_Text (Half (7.5)));
    Put ("ratio "); Put (Real_Text (Ratio)); Put (" of "); Put (Count, 0); New_Line;
    Put ("whole "); Put_Line (Real_Text (Whole));
    Put (Real_Text (Ratio)); Put (" "); Put (Count, 0); New_Line;
    Put (Real_Text (Ratio));
    GNAT.IO.Put (GNAT.IO.Standard_Output, " and ");
    Put_Line (Real_Text (Half (Ratio)));
    while Ratio > 10.0 loop
        Ratio := Half (Ratio);
        Put ("halved to "); Put_Line (Real_Text (Ratio));
    end loop;
    if Ratio < Whole then
        Put_Line (Real_Text (Whole));
    else
        Put_Line (Real_Text (Ratio - Whole));
    end if;
end Main;
