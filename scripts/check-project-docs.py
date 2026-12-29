"""Check local Markdown links and release details in a Task Thread checkout."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import unquote

apk_path = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else None
os.chdir(Path(__file__).resolve().parents[1])
files = subprocess.check_output(["git", "ls-files", "-z"]).decode().split("\0")
tracked = {Path(name) for name in files if name}
directories = {parent for item in tracked for parent in item.parents}
errors = []
count = 0


def heading(text):
    # Handle the inline links and punctuation used in the project guides.
    text = re.sub(r"\[([^]]*)\]\([^)]*\)", r"\1", text)
    return re.sub(r"[^\w -]", "", text.lower().strip()).replace(" ", "-")


for name in files:
    if not name.endswith(".md") or name.startswith((".agents/", "docs/history/", "docs/superpowers/")):
        continue
    page = Path(name)
    if not page.is_file():
        errors.append(f"Missing tracked guide {name}")
        continue
    body = re.sub(r"```.*?```", "", page.read_text(encoding="utf-8"), flags=re.S)
    for link in re.findall(r"\]\(([^)\n]+)\)", body):
        if re.match(r"(?:[\w+.-]+:|//)", link):
            continue
        path, _, anchor = link.split(' "', 1)[0].strip("<>").partition("#")
        target = Path(os.path.normpath(page.parent / unquote(path))) if path else page
        count += 1
        if (target not in tracked and target not in directories) or not target.exists():
            errors.append(f"{name} points to missing or untracked {link}")
        elif anchor and target.suffix == ".md":
            titles = re.findall(r"^#+ (.*)$", target.read_text(encoding="utf-8"), re.M)
            if unquote(anchor).lower() not in {heading(title) for title in titles}:
                errors.append(f"{name} points to missing heading {link}")

readme = Path("README.md").read_text(encoding="utf-8")
version = json.loads(Path("package.json").read_text(encoding="utf-8"))["version"]
apk = f"TaskThread-{version}.apk"
for asset in (apk, "SHA256SUMS.txt"):
    if f"/releases/download/v{version}/{asset}" not in readme:
        errors.append(f"Expected a v{version} download link for {asset} in README.md")
if Path("LICENSE").read_bytes() != Path("android/app/src/main/assets/licenses/task-thread-MIT.txt").read_bytes():
    errors.append("The offline Android notice differs from LICENSE")
if apk_path is not None:
    checksum = hashlib.sha256()
    with apk_path.open("rb") as binary:
        for chunk in iter(lambda: binary.read(1024 * 1024), b""):
            checksum.update(chunk)
    if checksum.hexdigest() not in readme:
        errors.append("README.md is missing the SHA-256 of the supplied APK")
if errors:
    sys.exit("\n".join(errors))
print(f"Checked {count} links, Android license and v{version} download details.")
