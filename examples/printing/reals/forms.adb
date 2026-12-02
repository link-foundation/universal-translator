with Ada.Text_IO; use Ada.Text_IO;
with Ada.Numerics.Big_Numbers.Big_Integers;
with Ada.Strings.Fixed;

procedure Main is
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

    -- The forms the text of a real takes: the fewest digits that read back as
    -- the same real, without a point when it is whole and with an exponent when
    -- it is very large or very small.
    function Added (Left : Long_Float; Right : Long_Float) return Long_Float is
    begin
        return Left + Right;
    end Added;

    function Multiplied (Left : Long_Float; Right : Long_Float) return Long_Float is
    begin
        return Left * Right;
    end Multiplied;

    function Divided (Left : Long_Float; Right : Long_Float) return Long_Float is
    begin
        return Left / Right;
    end Divided;

    Tiny : Long_Float;

begin
    Put_Line (Real_Text (3.75));
    Put_Line (Real_Text (-40.0));
    Put_Line (Real_Text (98.6));
    Put_Line (Real_Text (100.0));
    Put_Line (Real_Text (0.0));
    Put_Line (Real_Text (-0.0));
    Put_Line (Real_Text (Added (0.1, 0.2)));
    Put_Line (Real_Text (Divided (1.0, 3.0)));
    Put_Line (Real_Text (Divided (2.0, 3.0)));
    Put_Line (Real_Text (Multiplied (4.35, 100.0)));
    Put_Line (Real_Text (9007199254740992.0));
    Put_Line (Real_Text (123456789012345680000.0));
    Put_Line (Real_Text (1.0e+21));
    Put_Line (Real_Text (-2.5e+25));
    Put_Line (Real_Text (1.7976931348623157e+308));
    Put_Line (Real_Text (0.000001));
    Put_Line (Real_Text (0.00000123));
    Put_Line (Real_Text (1.0e-7));
    Put_Line (Real_Text (-1.5e-7));
    Put_Line (Real_Text (2.2250738585072014e-308));

    -- The smallest real above zero, halved down to it.
    Tiny := 1.0;
    for Step in Long_Long_Integer range 0 .. 1073 loop
        Tiny := Tiny / 2.0;
    end loop;
    Put_Line (Real_Text (Tiny));
    Put_Line (Real_Text (Tiny * 3.0));
end Main;
