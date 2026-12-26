"""Where the app really lies when macOS runs it from somewhere else.

An app that a browser saved, and that nobody has moved in the Finder since, is run from a passing place that cannot be
written (App Translocation). That can hold for an app in Applications, too, if it still bears the browser's mark: our installer
takes it off, but may fail to. The app then looks to itself as if it lay on a disk image. The system knows the first place, and
is asked for it here.
"""
import ctypes
import os
from pathlib import Path

__all__ = ["first_place", "same"]

# Every passing place has this folder in its path, so nobody has to be asked about any other.
PASSING = "AppTranslocation"
SECURITY = "/System/Library/Frameworks/Security.framework/Security"
CORE = "/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation"
LONGEST = 4096


def _asked(app):
    """The first place of an app that runs from a passing one, as the system tells it, or None."""
    try:
        core, security = ctypes.CDLL(CORE), ctypes.CDLL(SECURITY)
        tell = security.SecTranslocateCreateOriginalPathForURL
    except (OSError, AttributeError):
        return None  # The system does not promise this function, and has not always had it.
    core.CFURLCreateFromFileSystemRepresentation.restype = tell.restype = ctypes.c_void_p
    core.CFURLCreateFromFileSystemRepresentation.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_long, ctypes.c_bool]
    core.CFURLGetFileSystemRepresentation.argtypes = [ctypes.c_void_p, ctypes.c_bool, ctypes.c_char_p, ctypes.c_long]
    core.CFURLGetFileSystemRepresentation.restype = ctypes.c_bool
    core.CFRelease.argtypes = [ctypes.c_void_p]
    tell.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
    path = os.fsencode(app)
    here = core.CFURLCreateFromFileSystemRepresentation(None, path, len(path), True)
    if not here:
        return None
    first = tell(here, None)
    core.CFRelease(here)
    if not first:
        return None
    held = ctypes.create_string_buffer(LONGEST)
    told = core.CFURLGetFileSystemRepresentation(first, True, held, LONGEST)
    core.CFRelease(first)
    return Path(os.fsdecode(held.value)) if told else None


def first_place(path):
    """Where a file of an app lies, though the app may run from a passing place. Any other path is answered as it is."""
    path = Path(path)
    if PASSING not in path.parts:
        return path
    app = next((folder for folder in (path, *path.parents) if folder.suffix == ".app"), None)
    first = _asked(app) if app else None
    return first / path.relative_to(app) if first else path


def same(one, other):
    """Whether two paths lead to the same place, however each is written: the system may write one another way than we do."""
    try:
        return os.path.samefile(one, other)
    except OSError:
        return Path(one) == Path(other)
