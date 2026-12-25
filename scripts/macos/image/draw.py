"""Draw the pictures the disk image needs: the app's icon and what stands behind the icons in its window.

    python3 -B scripts/macos/image/draw.py

Run it on a Mac after changing window.html, icon.html or what belongs to them, and commit icon.png, window.png and
drawn.sha256 with the change. The build only takes them as they are. It needs Google Chrome, or another Chromium named
by CHROME; one that does not know `corner-shape` would give the icon plain round corners. Chrome 156 was used.
"""
from contextlib import suppress
from functools import partial
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from queue import Empty, Queue
import subprocess
import tempfile
from threading import Thread

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent.parent
# How long Chrome is given for one picture, and then to end, in seconds.
PATIENCE, FAREWELL = 60, 5
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")

# Everything the pictures are drawn from, and the file that says what it was when they were drawn.
SOURCES = [*(HERE / name for name in ("window.html", "window.css", "window.js", "sound.js", "apng.js", "window.json", "icon.html", "icon.css")),
           *(ROOT / "panel" / name for name in ("icon/agent-inbox.png", "first/field.js", "styles/fonts.css", "fonts/Workbench.ttf",
                                                "fonts/JetBrainsMono.ttf"))]
STAMP = HERE / "drawn.sha256"


def stamp():
    """One figure for all the sources. Lines may end the Windows way in a checkout there, which changes no picture."""
    whole = sha256()
    for source in SOURCES:
        held = source.read_bytes()
        whole.update(sha256(held if source.suffix in (".png", ".ttf") else held.replace(b"\r\n", b"\n")).digest())
    return whole.hexdigest()


class Quiet(SimpleHTTPRequestHandler):
    """The files of the repository, and a place to hand in the picture of the window."""

    def do_PUT(self):
        self.server.drawn.put(self.rfile.read(int(self.headers["Content-Length"])))
        self.send_response(204)
        self.end_headers()

    def log_message(self, *_):
        pass


def chrome(folder, *options):
    return [CHROME, "--headless=new", f"--user-data-dir={folder / 'profile'}", "--hide-scrollbars", *options]


def whole(picture, page):
    """The picture, if it is a PNG from its first byte to its last. A half one must not take the place of a good one."""
    if not (picture.startswith(b"\x89PNG\r\n\x1a\n") and picture.endswith(b"IEND\xaeB`\x82")):
        raise SystemExit(f"Chrome made no whole picture of {page}.")
    return picture


def icon(folder, address):
    """The icon as a photograph of its page, see-through where nothing is drawn."""
    target = folder / "icon.png"
    # What counts is the picture and not how Chrome ended: on its way out it now and then hangs, with the picture long written.
    with suppress(subprocess.TimeoutExpired):
        subprocess.run(chrome(folder, "--window-size=1024,1024", "--force-device-scale-factor=1", "--default-background-color=00000000",
                              f"--screenshot={target}", f"{address}/icon.html"), capture_output=True, timeout=PATIENCE)
    return whole(target.read_bytes() if target.is_file() else b"", "icon.html")


def window(folder, address, drawn):
    """The window's moving picture, which its page puts together and hands in."""
    page = subprocess.Popen(chrome(folder, "--remote-debugging-port=0", f"{address}/window.html?photograph"),
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        return whole(drawn.get(timeout=PATIENCE), "window.html")
    except Empty:
        raise SystemExit("window.html handed in no picture.") from None
    finally:
        page.terminate()
        try:
            page.wait(timeout=FAREWELL)
        except subprocess.TimeoutExpired:
            page.kill()
            page.wait()


def main():
    # Its own small server, for this computer only: a page opened as a file may not load modules.
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(ROOT)))
    server.drawn = Queue()
    Thread(target=server.serve_forever, daemon=True).start()
    address = f"http://127.0.0.1:{server.server_port}/{HERE.relative_to(ROOT).as_posix()}"
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as name:
        folder = Path(name)
        pictures = {"icon.png": icon(folder, address), "window.png": window(folder, address, server.drawn)}
    server.shutdown()
    # Only once both are drawn do they take the place of those before.
    for name, picture in pictures.items():
        (HERE / name).write_bytes(picture)
    STAMP.write_text(stamp() + "\n", encoding="utf8", newline="\n")


if __name__ == "__main__":
    main()
