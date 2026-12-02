program Main;

// The shortest text that reads back as the same real.
function RealText(Number: Double): String;
type
    // A whole number, a decimal digit in each place, the units first.
    Whole = array[0..799] of Int64;
var
    Bits: QWord;
    Fraction, Mantissa: Int64;
    Biased, Places, Position, Top, Index, Count, Point, Half: LongInt;
    Scale, Value, Low, High, Down, Up: Whole;
    Found: Boolean;
    Sign, Shown, Power: String;

    procedure Multiply(var Digits: Whole; Factor: Int64);
    var
        Place: LongInt;
        Carry: Int64;
    begin
        Carry := 0;
        for Place := 0 to 799 do
        begin
            Carry := Carry + Digits[Place] * Factor;
            Digits[Place] := Carry mod 10;
            Carry := Carry div 10;
        end;
    end;

    // Above zero when Left is the larger, below zero when Right is.
    function Compare(const Left, Right: Whole): Int64;
    var
        Place: LongInt;
    begin
        Place := 799;
        while (Place > 0) and (Left[Place] = Right[Place]) do
            Place := Place - 1;
        Exit(Left[Place] - Right[Place]);
    end;

    // Whether a text between two reals reads back as this one.
    function Fits(Distance: Int64): Boolean;
    begin
        Exit((Distance > 0) or ((Distance = 0) and not Odd(Mantissa)));
    end;

begin
    Move(Number, Bits, 8);
    Fraction := Int64(Bits and $FFFFFFFFFFFFF);
    Biased := LongInt((Bits shr 52) and 2047);
    Sign := '';
    if Bits shr 63 = 1 then
        Sign := '-';
    if (Biased = 2047) and (Fraction = 0) then
        Exit(Sign + 'Infinity');
    if Biased = 2047 then
        Exit('NaN');
    if (Biased = 0) and (Fraction = 0) then
        Exit(Sign + '0');
    // The real is Mantissa * 2 ** (Biased - 1075), a real below the smallest
    // power of two Mantissa * 2 ** -1074. A text reads back as it when it
    // lies between Low and High, counted in quarters of that power of two
    // and scaled to whole numbers with as many decimal places.
    Mantissa := Fraction;
    if Biased > 0 then
    begin
        Mantissa := Fraction + (Int64(1) shl 52);
        Biased := Biased - 1;
    end;
    Places := 0;
    if Biased < 1076 then
        Places := 1076 - Biased;
    FillChar(Scale, SizeOf(Scale), 0);
    Scale[0] := 1;
    for Index := 1 to Places do
        Multiply(Scale, 5);
    for Index := 1077 to Biased do
        Multiply(Scale, 2);
    Value := Scale;
    Multiply(Value, 4 * Mantissa);
    Low := Scale;
    if (Fraction = 0) and (Biased > 0) then
        Multiply(Low, 4 * Mantissa - 1)
    else
        Multiply(Low, 4 * Mantissa - 2);
    High := Scale;
    Multiply(High, 4 * Mantissa + 2);
    Position := 799;
    while High[Position] = 0 do
        Position := Position - 1;
    // The fewest digits first: the number that ends at this place below the
    // real and the one above it, and of two that read back the nearer one.
    Position := Position + 1;
    repeat
        Position := Position - 1;
        Down := Value;
        for Index := 0 to Position - 1 do
            Down[Index] := 0;
        Up := Down;
        Index := Position;
        while Up[Index] = 9 do
        begin
            Up[Index] := 0;
            Index := Index + 1;
        end;
        Up[Index] := Up[Index] + 1;
        Half := -1;
        if Position > 0 then
        begin
            Down[Position - 1] := 5;
            Half := LongInt(Compare(Value, Down));
            Down[Position - 1] := 0;
        end;
        Found := Fits(Compare(Down, Low));
        if Fits(Compare(High, Up)) and (not Found or (Half > 0)
            or ((Half = 0) and Odd(Down[Position]))) then
        begin
            Down := Up;
            Found := True;
        end;
    until Found;
    Top := 799;
    while Down[Top] = 0 do
        Top := Top - 1;
    Shown := '';
    for Index := Top downto Position do
        Shown := Shown + Chr(48 + Down[Index]);
    Count := Length(Shown);
    Point := Count + Position - Places;
    if (Count <= Point) and (Point <= 21) then
        Shown := Shown + StringOfChar('0', Point - Count)
    else if (0 < Point) and (Point <= 21) then
        Insert('.', Shown, Point + 1)
    else if (-6 < Point) and (Point <= 0) then
        Shown := '0.' + StringOfChar('0', -Point) + Shown
    else
    begin
        if Count > 1 then
            Insert('.', Shown, 2);
        Str(Abs(Point - 1), Power);
        if Point < 1 then
            Shown := Shown + 'e-' + Power
        else
            Shown := Shown + 'e+' + Power;
    end;
    Exit(Sign + Shown);
end;

// The forms the text of a real takes: the fewest digits that read back as
// the same real, without a point when it is whole and with an exponent when
// it is very large or very small.
function Added(Left: Double; Right: Double): Double;
begin
    Exit(Left + Right);
end;

function Multiplied(Left: Double; Right: Double): Double;
begin
    Exit(Left * Right);
end;

function Divided(Left: Double; Right: Double): Double;
begin
    Exit(Left / Right);
end;

var
    Tiny: Double;
    Step: Int64;

begin
    WriteLn(RealText(3.75));
    WriteLn(RealText(-40.0));
    WriteLn(RealText(98.6));
    WriteLn(RealText(100.0));
    WriteLn(RealText(0.0));
    WriteLn(RealText(-0.0));
    WriteLn(RealText(Added(0.1, 0.2)));
    WriteLn(RealText(Divided(1.0, 3.0)));
    WriteLn(RealText(Divided(2.0, 3.0)));
    WriteLn(RealText(Multiplied(4.35, 100.0)));
    WriteLn(RealText(9007199254740992.0));
    WriteLn(RealText(123456789012345680000.0));
    WriteLn(RealText(1e+21));
    WriteLn(RealText(-2.5e+25));
    WriteLn(RealText(1.7976931348623157e+308));
    WriteLn(RealText(0.000001));
    WriteLn(RealText(0.00000123));
    WriteLn(RealText(1e-7));
    WriteLn(RealText(-1.5e-7));
    WriteLn(RealText(2.2250738585072014e-308));

    // The smallest real above zero, halved down to it.
    Tiny := 1.0;
    for Step := 0 to 1073 do
    begin
        Tiny := Tiny / 2.0;
    end;
    WriteLn(RealText(Tiny));
    WriteLn(RealText(Tiny * 3.0));
end.
