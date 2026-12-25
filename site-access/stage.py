"""Stage tracked static files, never copy credentials, server or git metadata."""
from pathlib import Path
import shutil, subprocess
HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
stage = HERE / "stage"
if stage.exists():
    shutil.rmtree(stage)
stage.mkdir()
allowed = {".html", ".css", ".js", ".json", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".ico", ".woff", ".woff2", ".ttf", ".mp4", ".webm", ".m4a", ".mp3", ".txt", ".xml", ".pdf", ".avif", ".webmanifest"}
for raw in subprocess.check_output(["git", "-C", str(ROOT), "ls-files", "-z"]).split(b"\0"):
    if not raw:
        continue
    p = Path(raw.decode("utf-8"))
    if p.parts[0] == "site-access" or any(part.startswith(".") for part in p.parts) or p.suffix.lower() not in allowed:
        continue
    if p.suffix.lower() in {".json", ".txt"} and p.parts[0] not in {"data", "assets", "journal"} and p.name not in {"robots.txt", "manifest.json"}:
        continue
    src = ROOT / p
    if not src.is_file() or src.is_symlink():
        continue
    target = stage / p
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, target)
for required in ("index.html", "shop-admin.html", "js/site-access-admin.js"):
    if not (stage / required).is_file():
        raise SystemExit("Missing required asset: " + required)
print("Staged", sum(p.is_file() for p in stage.rglob("*")), "static assets.")
