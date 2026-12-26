"""Refresh local language marks. Review upstream changes before committing."""
from pathlib import Path
import subprocess
from xml.etree import ElementTree

dest = Path(__file__).resolve().parents[2] / "examples/universal-app/public/brands"
dest.mkdir(exist_ok=True)
icons = "javascript typescript python ruby lua php c cpp csharp java go rust kotlin swift perl dart scala julia r groovy objc nim fortran vb bash matlab zig nasm llvm wat elixir crystal".split()
aliases = dict(cpp="cplusplus", objc="objectivec", vb="visualbasic", wat="wasm")
urls = {"blood": "https://blood-lang.org/favicon.svg", "kova": "https://kovalang.org/favicon.svg"}
for language in icons:
    icon = aliases.get(language, language)
    variant = "plain" if language == "objc" else "original"
    urls[language] = f"https://raw.githubusercontent.com/devicons/devicon/master/icons/{icon}/{icon}-{variant}.svg"

urls.update({
    "agda":"https://agda.readthedocs.io/en/latest/_images/agda.svg",
    "d":"https://dlang.org/images/dlogo.svg",
    "gml":"https://gamemaker.io/next/images/icons/safari-pinned-tab.svg",
    "rattle":"https://rattle-lang.org/favicon.svg",
    "rocq":"https://rocq-prover.org/_/Njk3Njg5NzliYmU5OWFhNWFhNmFiY2Q1YTVmZmEwNzY/logos/logo-rocq-blue_orange.svg",
    "lean":"https://lean-lang.org/static/apple-touch-icon.png",
    "arm64":"https://cdn.simpleicons.org/arm",
    "cil":"https://cdn.simpleicons.org/dotnet",
    "pascal":"https://raw.githubusercontent.com/PKief/vscode-material-icon-theme/main/icons/pascal.svg",
})
for icon in ["ada", "sql", "assembly"]:
    language = "gas" if icon == "assembly" else icon
    urls[language] = f"https://raw.githubusercontent.com/vscode-icons/vscode-icons/master/icons/file_type_{icon}.svg"

for language, url in urls.items():
    fetched = subprocess.run(["curl", "--max-time", "12", "-fsSL", url], capture_output=True)
    if fetched.returncode:
        print(language, fetched.stderr)
        continue
    if language == "lean":
        assert fetched.stdout.startswith(b"\x89PNG")
        (dest / "lean.png").write_bytes(fetched.stdout)
        continue
    root = ElementTree.fromstring(fetched.stdout)
    assert root.tag.endswith("svg")
    for node in root.iter():
        assert not node.tag.endswith(("script", "foreignObject"))
        for key, value in node.attrib.items():
            assert not key.startswith("on")
            if key.endswith("href"):
                assert value.startswith("#")
    print(language, len(fetched.stdout), flush=True)
    (dest / f"{language}.svg").write_bytes(fetched.stdout)
