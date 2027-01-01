#!/usr/bin/env bash
# Build the Java and .NET host bindings once for an isolated batch.
set -euo pipefail

host=${1:?Expected an empty host directory}
javac -d "$host" common-library/{MachineHostIO,CommonLibrary}.java examples/programs/drivers/ReplayJvmRandom.java
project="$host/dotnet"
mkdir "$project"
cp common-library/{MachineHostIO,CommonLibrary}.cs "$project/"
sdk=$(dotnet --version)
cat >"$project/MachineHostIO.csproj" <<PROJECT
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net${sdk%%.*}.0</TargetFramework>
    <GenerateRuntimeConfigurationFiles>true</GenerateRuntimeConfigurationFiles>
  </PropertyGroup>
</Project>
PROJECT
# An output directory that contains the project causes the SDK's default
# source glob to exclude the entire project and emit an empty assembly.
dotnet build --disable-build-servers --nologo -v quiet -o "$project/out" "$project"
cp "$project/out/MachineHostIO.dll" "$host/"
cp "$project/out/MachineHostIO.runtimeconfig.json" "$host/Program.runtimeconfig.json"
# Build the replay hook separately so normal observations keep their own RNG.
cp examples/programs/drivers/ReplayDotNetRandom.cs "$project/"
dotnet build --disable-build-servers --nologo -v quiet --no-restore \
  -p:DefineConstants=UT_REPLAY_RANDOM -o "$host/replay" "$project"
