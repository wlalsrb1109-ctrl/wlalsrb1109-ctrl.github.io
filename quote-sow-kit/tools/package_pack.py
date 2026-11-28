"""Build the deliverable ZIP and print the file inventory.

    pro-bundle/Quote-SOW-Pro-Pack-v1.0.zip

The zip holds a single folder so the buyer's Downloads folder stays tidy, and it
includes SPEC.md and Quick-Start.md alongside the files that ship to the buyer.
"""
import os
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

FILES = [
    "Read me.txt",
    "Quick-Start.md",
    "Quote-SOW-Pack.xlsx",
    "Quote-Template.docx",
    "SOW-Template.docx",
    "Change-Order-Template.docx",
    "Scope-Change-Playbook.pdf",
    "Notion-Quote-SOW-Pack.md",
    "SPEC.md",
]
SOURCES = {
    "Read me.txt": "pro-bundle/README.txt",
    "Quick-Start.md": "pro-bundle/Quick-Start.md",
    "Quote-SOW-Pack.xlsx": "pro-bundle/Quote-SOW-Pack.xlsx",
    "Quote-Template.docx": "pro-bundle/Quote-Template.docx",
    "SOW-Template.docx": "pro-bundle/SOW-Template.docx",
    "Change-Order-Template.docx": "pro-bundle/Change-Order-Template.docx",
    "Scope-Change-Playbook.pdf": "pro-bundle/Scope-Change-Playbook.pdf",
    "Notion-Quote-SOW-Pack.md": "pro-bundle/Notion-Quote-SOW-Pack.md",
    "SPEC.md": "pro-bundle/SPEC.md",
}

missing = [f for f, src in SOURCES.items() if not os.path.exists(src)]
if missing:
    raise SystemExit("missing source files: %s" % missing)

out = "pro-bundle/Quote-SOW-Pro-Pack-v1.0.zip"
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for name in FILES:
        z.write(SOURCES[name], "Quote-SOW-Pro-Pack/" + name)

print("wrote", out, "(%.1f KB)" % (os.path.getsize(out) / 1024))
print()
print("%-34s %10s" % ("file", "size"))
for name in FILES:
    print("%-34s %9.1f KB" % (name, os.path.getsize(SOURCES[name]) / 1024))
