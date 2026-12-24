"""The face of the user's own Muse. Everybody gives theirs a look of its own, so it is read here and never shipped.

Muse keeps one large picture inside a small record. The record is only read. The picture is made small before the page
gets it, since it is drawn a few points wide and handed over with every snapshot, and it stands still however it moves in Muse.
"""
import base64
import json

import muse
import system
from panel_hermes import kind_of

# What the face goes by among the faces on the page.
OWN = "muse:own"
# Points across, enough for a face on a sharp screen.
SIDE = 96
# Muse itself keeps no picture above a million and a half characters.
LARGEST = 2 * 1024 * 1024
# How often a picture that could not be used is tried again: once may be a busy moment, always is a picture that is none.
TRIES = 3


class Portrait:
    """The face of this computer's Muse, made again only when its record has changed."""

    def __init__(self, folder=None, small=system.small_picture):
        self._folder, self._small = folder, small
        self._known, self._tries = (None, None), 0

    def _made(self, path):
        """The face made out of the record, or None where it holds no picture that can be used."""
        with path.open("rb") as file:
            text = file.read(LARGEST + 1)
        if len(text) > LARGEST:
            return None
        try:
            data = base64.b64decode(json.loads(text)["base64"], validate=True)
        except (ValueError, KeyError, TypeError):
            return None
        small = self._small(data, SIDE) if data else None
        kind = kind_of(small) if small else None
        return {"picture": f"data:{kind};base64,{base64.b64encode(small).decode('ascii')}"} if kind else None

    def __call__(self):
        """The face as the page takes it, or None where there is none. One that cannot be used is a ValueError."""
        folder = muse.CACHE if self._folder is None else self._folder
        if folder is None:
            return None
        path = folder / muse.PICTURE
        try:
            state = path.stat()
        except FileNotFoundError:
            return None
        mark = (state.st_mtime_ns, state.st_size)
        if self._known[0] != mark:
            self._known, self._tries = (mark, None), 0
        if self._known[1] is None and self._tries < TRIES:
            self._tries += 1
            self._known = (mark, self._made(path))
        if self._known[1] is None:
            raise ValueError("The picture of Muse cannot be used")
        return self._known[1]
