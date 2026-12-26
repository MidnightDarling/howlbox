"""Putting the app into Applications, as the installer does (panel_install.py).

It goes by the same rules as the agents' way of installing (plugins/howlbox-guide): the new app is copied beside its place
and looked at there, the one before steps aside and then goes to the Trash, and whatever goes wrong, what was there before
is still there. No password is asked for.

A browser marks what it saves, and macOS stops a marked app until its user allows it. Whoever sees the installer has allowed
this app. Its copy would bear the mark as well and be stopped once more, with the advice to throw it away. So the mark is taken
off the copy, once the copy's seal has shown that it is the very app that was allowed. Nothing else is freed of its mark.
"""
import contextlib
import logging
import os
from pathlib import Path
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile
import time

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src" / "howlbox"))
from first_place import first_place, same  # noqa: E402

NAME, IDENTIFIER = "Howlbox.app", "io.github.midnightdarling.howlbox"
# Another folder than Applications to install to, for trying it out. The agents' way of installing knows the same name.
ELSEWHERE = "HOWLBOX_APPLICATIONS"
# Why it could not be: a newer one is there; another app has the name; the one there does not end; it could not be written;
# copying it did not come to an end.
NEWER, OTHER, RUNNING, KEPT, STUCK = "newer", "other", "running", "kept", "stuck"
# How long the one that is open is given to end, and how often it is looked at, in seconds.
PATIENCE, AGAIN = 6, .1
# How long a tool of the system may take, and then to be gone once it is stopped, in seconds. It is done in a moment, but on
# a disk that no longer answers it would never end, and the installer's window, as large as the screen, cannot be closed meanwhile.
LIMIT, STOPPED = 30, 1
# How long an install waits for its turn while another one exchanges the app, in seconds: a little longer than that one waits for the app to quit.
TURN = PATIENCE + 4
# What the folder a copy is made in begins with. Only the install that made it clears it away: a name alone does not say whose it is.
WORK = ".Howlbox-"
# The mark a browser puts on what it saves, and the line in which codesign tells an app's seal.
MARK, SEAL = "com.apple.quarantine", re.compile(rb"^CDHash=([0-9a-f]{40})$", re.MULTILINE)
VERSION = re.compile(r"[0-9]{1,6}(\.[0-9]{1,6}){0,3}")


class Refused(Exception):
    """The app was not installed, and what was there before is as it was. `version` is that of a newer one."""

    def __init__(self, why, version=None):
        super().__init__(why)
        self.why, self.version = why, version


def folders():
    """Where apps lie: everybody's folder, then the user's own."""
    named = os.environ.get(ELSEWHERE, "")
    return [Path(named)] if os.path.isabs(named) else [Path("/Applications"), Path.home() / "Applications"]


def about(app):
    """What an app says of itself, or nothing where it cannot be read."""
    try:
        told = plistlib.loads((app / "Contents" / "Info.plist").read_bytes())
    except Exception:  # plistlib raises unrelated types for damaged files.
        return {}
    return told if isinstance(told, dict) else {}


def ours(app):
    return about(app).get("CFBundleIdentifier") == IDENTIFIER


def version(app):
    """The version an app gives itself, for the eye and for comparing. One that is no version is "unknown" and comes before every other."""
    told = str(about(app).get("CFBundleShortVersionString", ""))
    return (told, tuple(map(int, told.split(".")))) if VERSION.fullmatch(told) else ("unknown", ())


def destination(where):
    """The folder the app goes into. A Howlbox that is installed already keeps its folder."""
    for folder in where:
        if ours(folder / NAME):
            return folder
    return next((folder for folder in where if folder.is_dir() and os.access(folder, os.W_OK)), where[-1])


def _tool(*command, told=subprocess.DEVNULL):
    """Run a tool of the system and answer the number it ends with. One that takes too long is stopped, and left behind if even that does not end it.

    `told` is a file for what it says on its second channel, where codesign says everything.
    """
    tool = subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=told)
    try:
        return tool.wait(LIMIT)
    except subprocess.TimeoutExpired:
        tool.kill()
        with contextlib.suppress(subprocess.TimeoutExpired):
            tool.wait(STOPPED)
        raise


def copy(app, new):
    """ditto keeps the app's links, its seal and its marks."""
    ended_with = _tool("/usr/bin/ditto", str(app), str(new))
    if ended_with:
        raise subprocess.CalledProcessError(ended_with, "ditto")


def sealed(app):
    """Whether nothing in the app was changed since it was sealed. Anybody can make such a seal: it says that the copy is whole."""
    return _tool("/usr/bin/codesign", "--verify", "--deep", "--strict", str(app)) == 0


def seal(app):
    """What an app's seal comes down to: one number for all that was sealed, the same for a copy and for no other app. None without a seal."""
    with tempfile.TemporaryFile() as told:
        _tool("/usr/bin/codesign", "--display", "-vvv", str(app), told=told)
        told.seek(0)
        found = SEAL.search(told.read())
    return found[1].decode("ascii") if found else None


def free(app):
    """Take the mark of a download off an app. Where that fails macOS asks about it once more, and nothing is lost."""
    if _tool("/usr/bin/xattr", "-d", "-r", MARK, str(app)):
        logging.warning("The mark of a download could not be taken off")


def discard(app):
    """Move an app to the Trash."""
    import Foundation

    done, _, error = Foundation.NSFileManager.defaultManager().trashItemAtURL_resultingItemURL_error_(
        Foundation.NSURL.fileURLWithPath_(str(app)), None, None)
    if not done:
        raise OSError(f"The Trash did not take it: {error.code() if error else 'no reason given'}")


def _alive(process):
    try:
        os.kill(process, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    return True


def running(app):
    """The programs that are open from where the app lies, but for this one."""
    import AppKit

    known = AppKit.NSRunningApplication.runningApplicationsWithBundleIdentifier_(IDENTIFIER)
    return [one for one in known if one.bundleURL() and one.processIdentifier() not in (-1, os.getpid())
            and same(first_place(one.bundleURL().path()), app)]


def ended(programs):
    """Ask programs to quit, as their own menu would, and answer whether all of them have."""
    # Read once: a program that has ended may have no number any more.
    numbers = [one.processIdentifier() for one in programs]
    for one in programs:
        one.terminate()
    until = time.monotonic() + PATIENCE
    while any(map(_alive, numbers)):
        if time.monotonic() > until:
            return False
        time.sleep(AGAIN)
    return True


def open_app(app):
    """Open an app as a program of its own: the installer bears the same name and is open. Nobody waits for it, as macOS may ask first."""
    subprocess.Popen(["/usr/bin/open", "-n", str(app)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)


def _exchange(new, place, old):
    """The new app takes its place. The one before steps aside for it, and comes back if that does not come to pass."""
    if not old:
        new.rename(place)
        return None
    aside = place.with_name(f"Howlbox {version(old)[0]} {time.strftime('%H.%M.%S')}.app")
    old.rename(aside)
    try:
        new.rename(place)
    except OSError:
        aside.rename(old)
        raise
    return aside


def _away(app):
    """To the Trash, if it takes it. The new app is in its place by then, and does not hang on this."""
    try:
        discard(app)
    except Exception as error:
        logging.warning("The Howlbox before could not be moved to the Trash: %s", type(error).__name__)


def _exchange_open(new, place, old):
    """The exchange, for an app that may be open: it is asked to quit first, and opened again if it is to stay after all."""
    programs = running(old) if old else []
    if programs and not ended(programs):
        raise Refused(RUNNING)
    try:
        return _exchange(new, place, old)
    except OSError:
        if programs:
            open_app(old)
        raise


@contextlib.contextmanager
def alone(folder):
    """Only one install at a time exchanges the app in `folder`. The system lets go of the folder when the program ends, however it ends."""
    try:
        import fcntl
    except ImportError:  # Windows, where nothing is installed this way.
        yield
        return
    held = os.open(folder, os.O_RDONLY)
    try:
        until = time.monotonic() + TURN
        while True:
            try:
                fcntl.flock(held, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except BlockingIOError:
                if time.monotonic() > until:
                    raise Refused(STUCK) from None
                time.sleep(AGAIN)
        yield
    finally:
        os.close(held)


def _replaceable(app, place):
    """The Howlbox that is at `place` and may make way for `app`, or None if nothing is there. `Refused` if what is there has to stay."""
    if not ours(place):
        if os.path.lexists(place):
            raise Refused(OTHER)
        return None
    if version(place)[1] > version(app)[1]:
        raise Refused(NEWER, version(place)[0])
    return place


def put(app, folder):
    """Install `app` into `folder`, in the place of the Howlbox there if there is one, and answer where it is. `Refused` says why not."""
    place = folder / NAME
    _replaceable(app, place)
    work = None
    try:
        folder.mkdir(parents=True, exist_ok=True)
        # A folder only this user can look into, under a name nobody can know before: no other install gets in the way of this one.
        work = Path(tempfile.mkdtemp(prefix=WORK, dir=folder))
        new = work / NAME
        copy(app, new)
        if not (ours(new) and sealed(new) and seal(new) == seal(app)):
            raise OSError("The copy is not the app")
        free(new)
        with alone(folder):
            # Looked at again: another install may have been here while this one copied.
            aside = _exchange_open(new, place, _replaceable(app, place))
    except (OSError, subprocess.SubprocessError) as error:
        logging.warning("Howlbox could not be put into its place: %s", type(error).__name__)
        raise Refused(STUCK if isinstance(error, subprocess.TimeoutExpired) else KEPT) from error
    finally:
        if work:
            shutil.rmtree(work, ignore_errors=True)
    if aside:
        _away(aside)
    return place
