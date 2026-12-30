#!/usr/bin/env bash
# Exercise the same machine ABI calls on both managed hosts.
set -euo pipefail
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp common-library/{MachineHostIO,CommonLibrary}.{cs,java} "$work/"
cd "$work"

cat > checks <<'CHECKS'
long dir = MachineHostIO.text_value("items");
long file = MachineHostIO.text_value("items/data");
long moved = MachineHostIO.text_value("items/new");
long link = MachineHostIO.text_value("link");
long word = MachineHostIO.text_value("é");
check(MachineHostIO.make_directory(dir) == 0);
check(MachineHostIO.is_directory(dir) == 1 && MachineHostIO.is_file(dir) == 0);
check(MachineHostIO.try_truncate_file(file, 0) == 0 && MachineHostIO.is_file(file) == 0);
check(MachineHostIO.append_file(file, word) == 0);
check(MachineHostIO.append_file(file, word) == 0);
check(MachineHostIO.is_file(file) == 1 && MachineHostIO.is_directory(file) == 0);
check(MachineHostIO.is_symlink(link) == 1 && MachineHostIO.is_symlink(file) == 0);
check(MachineHostIO.real_path(link) == MachineHostIO.real_path(file));
check(MachineHostIO.file_size(link) == 4);
check(MachineHostIO.try_truncate_file(file, -1) == 0);
check(MachineHostIO.try_truncate_file(file, 4) == 0);
check(MachineHostIO.try_truncate_file(file, 4294967297L) == 0);
check(MachineHostIO.try_truncate_file(file, 2) == 1);
check(MachineHostIO.read_file(file) == word);
check(MachineHostIO.rename_path(file, moved) == 0);
check(MachineHostIO.is_file(file) == 0 && MachineHostIO.is_file(moved) == 1);
check(MachineHostIO.append_file(file, word) == 0);
long[] names = MachineHostIO.list_directory(dir);
check(names[0] == MachineHostIO.text_value("data"));
check(names[1] == MachineHostIO.text_value("new"));
check(MachineHostIO.remove_file(file) == 0);
check(MachineHostIO.remove_file(moved) == 0);
check(MachineHostIO.remove_directory(dir) == 0);
check(MachineHostIO.is_directory(dir) == 0);
CHECKS

ln -s items/data link
cat > Probe.java <<'JAVA'
class Probe {
    static void check(boolean ok) { if (!ok) throw new AssertionError(); }
    public static void main(String[] args) throws Exception {
JAVA
cat checks >> Probe.java
echo '    } }' >> Probe.java
javac -J-Xmx96m -J-XX:ActiveProcessorCount=1 -encoding UTF-8 ./*.java
java -Xmx96m -XX:ActiveProcessorCount=1 Probe

export DOTNET_PROCESSOR_COUNT=1 DOTNET_CLI_TELEMETRY_OPTOUT=1
sdk=$(dotnet --version)
cat > Probe.csproj <<PROJECT
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net${sdk%%.*}.0</TargetFramework>
    <OutputType>Exe</OutputType>
  </PropertyGroup>
</Project>
PROJECT
echo 'static void check(bool ok) { if (!ok) throw new System.Exception(); }' > Probe.cs
cat checks >> Probe.cs
dotnet build --disable-build-servers --nologo -v quiet
dotnet "bin/Debug/net${sdk%%.*}.0/Probe.dll"
