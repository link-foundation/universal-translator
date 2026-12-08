program draw_until_ten;

// Universal Translator bounded random operation: ut_random_below2
{$ifdef UT_REPLAY_RANDOM}
{$linklib c}
function ut_random_below2_replay(limit: Int64): Int64; cdecl; external name 'ut_host_random_below';
{$else}
{$push}
{$J+}
{$endif}
function ut_random_below2(limit: Int64): Int64;
{$ifndef UT_REPLAY_RANDOM}
const
    seeded: Boolean = False;
var
    candidate, ceiling: Int64;
{$endif}
begin
{$ifdef UT_REPLAY_RANDOM}
    Exit(ut_random_below2_replay(limit));
{$else}
    if (limit < 1) or (limit > 2147483647) then
    begin
        System.WriteLn(System.StdErr, 'invalid bounded random draw');
        System.Halt(1);
    end;
    if not seeded then
    begin
        System.Randomize;
        seeded := True;
    end;
    ceiling := 2147483648 - (2147483648 mod limit);
    repeat
        candidate := Int64(System.Random(1073741824)) * 2 + System.Random(2);
    until candidate < ceiling;
    Exit(candidate mod limit);
{$endif}
end;
{$ifndef UT_REPLAY_RANDOM}
{$pop}
{$endif}

var
    chosen, other: Int64;

begin
    while True do
    begin
        chosen := ut_random_below2(20);
        WriteLn(chosen);
        if chosen = 10 then
            System.Break;
        other := ut_random_below2(20);
        WriteLn(other);
    end;
end.
