with Ada.Text_IO; use Ada.Text_IO;
with Ada.Strings.UTF_Encoding.Wide_Wide_Strings;

procedure Main is
   package Number_IO is new Integer_IO (Long_Long_Integer);
   use Number_IO;

   procedure Report (Sample : String) is
   begin
      Put (Ada.Strings.UTF_Encoding.Wide_Wide_Strings.Decode (" " & Sample)'Length - 1, 0); New_Line;
      Put (Ada.Strings.UTF_Encoding.Wide_Wide_Strings.Encode (Ada.Strings.UTF_Encoding.Wide_Wide_Strings.Decode (" " & Sample), Ada.Strings.UTF_Encoding.UTF_8)'Length - 1, 0); New_Line;
   end Report;
begin
   Report ("møøse");
   Report ("𝔘𝔫𝔦𝔠𝔬𝔡𝔢");
   Report ("J̲o̲s̲é̲");
   Report ("");
end Main;
