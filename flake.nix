{
  description = "Universal Translator CLI and contributor tools";

  inputs.nixpkgs.url = "https://channels.nixos.org/nixpkgs-unstable/nixexprs.tar.zst";

  # Nixpkgs dropped Intel macOS after 26.05.
  inputs.intelMac.url = "github:NixOS/nixpkgs/nixos-26.05";

  outputs = { nixpkgs, intelMac, ... }:
    let
      eachSystem = f: nixpkgs.lib.genAttrs [
        "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin"
      ] (system:
        let source = if system == "x86_64-darwin" then intelMac else nixpkgs;
        in f source.legacyPackages.${system});
    in {
      packages = eachSystem (pkgs: {
        default = pkgs.callPackage ./package.nix { };
      });

      devShells = eachSystem (pkgs: {
        default = pkgs.mkShell {
          packages = with pkgs; [
            git nodejs_24 cargo rustc rustfmt clippy
          ];
        };
      });
    };
}
