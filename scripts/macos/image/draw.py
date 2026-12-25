"""Draw the pictures the disk image needs: the app's icon and what stands behind the icons in its window.

    python3 -B scripts/macos/image/draw.py

Run it on a Mac after changing window.html, icon.html or what belongs to them, and commit icon.png, window.tiff and
drawn.sha256 with the change. The build only takes them as they are. It needs Google Chrome, or another Chromium named
by CHROME; one that does not know `corner-shape` would give the icon plain round corners. Chrome 156 was used.
"""
from functools import partial
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from threading import Thread

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent.parent
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")

# Everything the pictures are drawn from, and the file that says what it was when they were drawn.
SOURCES = [*(HERE / name for name in ("window.html", "window.css", "window.js", "window.json", "icon.html", "icon.css")),
           *(ROOT / "panel" / name for name in ("icon/agent-inbox.png", "first/field.js", "styles/fonts.css", "fonts/Workbench.ttf",
                                                "fonts/JetBrainsMono.ttf", "fonts/Inter.ttf"))]
STAMP = HERE / "drawn.sha256"


def stamp():
    """One figure for all the sources. Lines may end the Windows way in a checkout there, which changes no picture."""
    whole = sha256()
    for source in SOURCES:
        held = source.read_bytes()
        whole.update(sha256(held if source.suffix in (".png", ".ttf") else held.replace(b"\r\n", b"\n")).digest())
    return whole.hexdigest()


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def photograph(page, size, scale, target, port, profile):
    """One page as a picture, `scale` pixels to a point, see-through where nothing is drawn."""
    subprocess.run([CHROME, "--headless=new", f"--user-data-dir={profile}", "--hide-scrollbars", "--virtual-time-budget=4000",
                    f"--force-device-scale-factor={scale}", f"--window-size={size[0]},{size[1]}", "--default-background-color=00000000",
                    f"--screenshot={target}", f"http://127.0.0.1:{port}/{page.relative_to(ROOT).as_posix()}"],
                   check=True, capture_output=True, timeout=60)
    if not target.is_file():
        raise SystemExit(f"Chrome made no picture of {page.name}.")


def main():
    plan = json.loads((HERE / "window.json").read_text(encoding="utf8"))
    size = plan["size"][0], plan["size"][1] + plan["spare"]
    # Its own small server, for this computer only: a page opened as a file may not load modules.
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        shoot = partial(photograph, port=server.server_port, profile=Path(folder) / "profile")
        icon, plain, fine, both = (Path(folder) / name for name in ("icon.png", "window.png", "window@2x.png", "window.tiff"))
        shoot(HERE / "icon.html", (1024, 1024), 1, icon)
        shoot(HERE / "window.html", size, 1, plain)
        shoot(HERE / "window.html", size, 2, fine)
        # Both go into one file, and the Finder takes the one that suits the screen.
        subprocess.run(["/usr/bin/sips", "-s", "dpiWidth", "144", "-s", "dpiHeight", "144", fine], check=True, capture_output=True)
        subprocess.run(["/usr/bin/tiffutil", "-cathidpicheck", plain, fine, "-out", both], check=True, capture_output=True)
        # Only once all of them are drawn do they take the place of those before.
        for picture in (icon, both):
            shutil.copyfile(picture, HERE / picture.name)
    STAMP.write_text(stamp() + "\n", encoding="utf8", newline="\n")
    server.shutdown()


if __name__ == "__main__":
    main()
