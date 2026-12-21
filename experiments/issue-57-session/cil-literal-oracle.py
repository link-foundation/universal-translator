"""Inspect the CLI tiny method body ILAsm emits for an int64 literal."""

import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

for literal in ("0", "1", "0x", "18446744073709551615", "18446744073709551616",
                "0x10000000000000000", "18446744073709551617"):
    source = f""".assembly Example {{}}
.method public static int64 Test() cil managed {{
  ldc.i8 {literal}
  ret
}}
"""
    with TemporaryDirectory() as work:
        Path(work, "example.il").write_text(source, encoding="utf-8")
        result = subprocess.run(
            [os.environ.get("ILASM", "ilasm"), "-dll", "-quiet",
             "-output=example.dll", "example.il"],
            cwd=work, capture_output=True, text=True, check=False,
        )
        record = {"literal": literal, "status": result.returncode}
        if result.returncode:
            record["diagnostic"] = (result.stdout + result.stderr).strip()
        else:
            image = Path(work, "example.dll").read_bytes()
            # 10-byte code in tiny format (size << 2 | 2), ldc.i8, imm64, ret.
            starts = [i for i in range(len(image) - 10)
                      if image[i:i + 2] == b"\x2a\x21" and image[i + 10] == 0x2a]
            start, = starts
            record["body"] = image[start:start + 11].hex()
            record["bits"] = int.from_bytes(image[start + 2:start + 10], "little")
        print(json.dumps(record))
