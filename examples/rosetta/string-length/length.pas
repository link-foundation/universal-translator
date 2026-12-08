program MeasureText;
{$codepage utf8}

procedure Report(Sample: UTF8String);
begin
  WriteLn(System.Length(System.UnicodeStringToUCS4String(System.UTF8Decode(Sample))) - 1);
  WriteLn(System.Length(System.UTF8Encode(System.UTF8Decode(Sample))));
end;

begin
  Report('møøse');
  Report('𝔘𝔫𝔦𝔠𝔬𝔡𝔢');
  Report('J̲o̲s̲é̲');
  Report('');
end.
