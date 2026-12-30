{ lib, stdenv, fetchurl, nodejs_24, makeWrapper, autoPatchelfHook }:

let
  manifest = lib.importJSON ./package.json;
  lock = lib.importJSON ./package-lock.json;
  grammar = lib.importJSON ./vendor/meta-language-grammar/SOURCE.json;
  upstream = fetchurl {
    url = "https://codeload.github.com/link-foundation/meta-language/tar.gz/${grammar.revision}";
    hash = "sha256-Dpu9rJNjmyvqnGmgB3xzNIhAnrkeYpa1L6mKZa1DtT8=";
  };

  # Preserve npm's nested resolution and select only the host's native canvas binary.
  os = if stdenv.hostPlatform.isDarwin then "darwin" else "linux";
  cpu = if stdenv.hostPlatform.isAarch64 then "arm64" else "x64";
  runtime = lib.filterAttrs (path: dep:
    path != "" && !(dep.dev or false)
    && builtins.elem os (dep.os or [ os ])
    && builtins.elem cpu (dep.cpu or [ cpu ])
    && builtins.elem "glibc" (dep.libc or [ "glibc" ])
  ) lock.packages;
  installModule = path: dep:
    let
      archive = fetchurl { url = dep.resolved; hash = dep.integrity; };
      dest = lib.escapeShellArg path;
    in ''
      mkdir -p ${dest}
      tar -xzf ${archive} --strip-components=1 -C ${dest}
    '';
in
stdenv.mkDerivation {
  pname = "universal-translator";
  inherit (manifest) version;
  src = lib.fileset.toSource {
    root = ./.;
    fileset = lib.fileset.unions [
      ./package.json ./bin ./common-library ./data ./js/src
      ./vendor/meta-language-grammar ./scripts/update-meta-grammar.mjs
      ./scripts/github-api.mjs
    ];
  };

  nativeBuildInputs = [ nodejs_24 makeWrapper ]
    ++ lib.optional stdenv.hostPlatform.isLinux autoPatchelfHook;
  buildInputs = lib.optional stdenv.hostPlatform.isLinux stdenv.cc.cc.lib;

  buildPhase = ''
    runHook preBuild
    ${lib.concatStringsSep "\n" (lib.mapAttrsToList installModule runtime)}

    # Reuse the installer’s original and patched digest checks without HTTP.
    mkdir upstream
    tar -xzf ${upstream} --strip-components=1 -C upstream \
      meta-language-${grammar.revision}/js/src meta-language-${grammar.revision}/LICENSE
    node --input-type=module <<'JS'
    import { readFile } from 'node:fs/promises';
    import { materializeMetaLanguage } from './scripts/update-meta-grammar.mjs';
    await materializeMetaLanguage({
      fetchSource: async url => new Response(await readFile(
        'upstream/' + url.split('/${grammar.revision}/')[1]
      )),
    });
    JS
    runHook postBuild
  '';

  installPhase = ''
    runHook preInstall
    app="$out/lib/universal-translator"
    mkdir -p "$app/js" "$out/bin"
    cp -R bin common-library data node_modules package.json vendor "$app/"
    cp -R js/src "$app/js/"
    makeWrapper ${nodejs_24}/bin/node "$out/bin/universal-translator" \
      --add-flags "$app/bin/universal-translator.js"
    runHook postInstall
  '';

  doInstallCheck = true;
  installCheckPhase = ''
    cd "$TMPDIR"
    result=$(echo 'console.log("Hello");' | "$out/bin/universal-translator" translate javascript python -)
    test "$result" = 'print("Hello")'
  '';

  meta = {
    mainProgram = "universal-translator";
    inherit (manifest) description;
    license = lib.licenses.unlicense;
  };
}
