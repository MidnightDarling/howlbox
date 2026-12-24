"""How much of the week of Muse is used, as muse.ai tells whoever is signed in there. On macOS only.

Muse writes no usage down on this computer and has no tool that could be asked, so this is the one app Howlbox asks for
itself, and only after the user switched it on. The user signs in on Muse's own page, in a window of Howlbox's
(`panel_muse_web.py`). No other app's sign-in is touched.
"""
from functools import cache
import platform
import sys
import threading
import time
import uuid

import panel_muse_web
from usage import SPANS, Window
from vendor_tool import SignedOut

# From this and the data folder comes the name of the store that holds the sign-in, so that two folders share none.
STORES = uuid.UUID("6b0d2e1c-54b7-4b0e-9c0b-9c8a1d6e5f27")


def windows(answer, now):
    """The week of Muse as a usage window, out of what muse.ai told. An account without a limit has none."""
    if answer is None:
        raise OSError("muse.ai could not be asked")
    if answer.get("signedOut"):
        raise SignedOut("nobody is signed in to muse.ai here")
    if answer.get("failed"):
        raise OSError(str(answer["failed"])[:60])
    if answer.get("state") != "METERED":
        return ()
    used, resets = answer.get("used"), answer.get("resetsAt")
    if not _number(used) or not 0 <= used <= 1000 or not (resets is None or _number(resets) and 0 < resets < 1e11):
        raise ValueError("Unknown Muse usage format")
    return (Window("seven_day", used, now, resets, SPANS["seven_day"], None),)


def _number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


@cache
def find():
    """What Muse can be asked through here, or None. A store of its own for the sign-in is there from macOS 14 on."""
    if sys.platform != "darwin" or int((platform.mac_ver()[0] or "0").split(".")[0]) < 14:
        return None
    try:
        import WebKit  # noqa: F401
    except ImportError:
        return None
    return panel_muse_web.SCRIPT


class Account:
    """The user's account at muse.ai, as far as Howlbox has to do with it: signing in, asking, and forgetting the sign-in."""

    def __init__(self, folder, site=None):
        self._site = site or panel_muse_web.Site(str(uuid.uuid5(STORES, str(folder.resolve()))))
        self._known = None
        # Whether there is leave to ask. Until somebody says so there is none.
        self._leave = False

    def ask(self):
        """The week as it is now. Called on a thread of its own; it waits for the answer."""
        if not self._leave:
            raise OSError("there is no leave to ask")
        answer = self._site.ask(self._known)
        self._known = answer.get("id") if answer and self._leave else None
        return windows(answer, time.time())

    def signing(self):
        """Whether the user is at it: the window to sign in is open."""
        return self._site.signing()

    def sign_in(self, title, then):
        """Open the window to sign in, or bring the open one to the front. `then` is called when it is gone, with
        the week it learned from whoever signed in, or None."""
        def over(answer):
            if self._leave:
                self._known = answer.get("id") if answer else None
                # This is the thread that draws the windows, and `then` may have to wait for the settings.
                threading.Thread(target=lambda: then(self._learned(answer)), daemon=True).start()

        if self._leave:
            self._site.sign_in(title, over)

    @staticmethod
    def _learned(answer):
        """The week in the answer that ended the sign-in, or None where there is none to go by."""
        try:
            return windows(answer, time.time())
        except (OSError, ValueError):
            return None

    def follow(self, leave):
        """The leave to ask is given, or it is not. Without it nothing is asked, and no sign-in is kept."""
        self._leave = leave
        if leave:
            self._site.keep()
            return
        self._known = None
        if find():
            self._site.erase()
