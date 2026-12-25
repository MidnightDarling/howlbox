"""How the window of the disk image looks: the layout file the Finder reads when the image is opened.

The Finder would write this file (.DS_Store) itself if it were asked to arrange the window. It then also writes down
which computer and which folder that happened in, and it needs somebody to be logged in. So the file is written here,
the same every time, with nothing in it but the window, the two icons and the name of the picture behind them.

The picture is image/window.tiff. It travels inside the app, not in a hidden folder beside it: whoever has the Finder
show hidden files would see that folder standing in the window. Where things stand is said once, in image/window.json,
for this file and for the drawing (image/window.js).
"""
import json
from pathlib import Path
import plistlib
import struct

IMAGE = Path(__file__).resolve().parent / "image"
PLAN = IMAGE / "window.json"
PICTURE = IMAGE / "window.tiff"
# Where the window opens, in points from the screen's lower left corner.
CORNER = (300, 300)

# A layout file is cut into blocks, each as long as a power of two and lying at a multiple of its length. An address
# is a block's place with that power in its last five bits. Places are counted from the fifth byte on.
BEFORE = 4
HEADER = 32
TREE, BOOK, LEAF = (0x20, 5), (0x800, 11), (0x1000, 12)
ADDRESSES, POWERS, LAST = 256, 32, 31


def pascal(text, room):
    """A name with its length before it, in a field of `room` bytes."""
    held = text.encode("ascii")
    if len(held) >= room:
        raise ValueError(f"Too long a name for the layout: {text}")
    return struct.pack(f">B{room - 1}s", len(held), held)


def alias(volume, app, picture):
    """The old kind of pointer to a file, which is how a layout names its picture: by its path on the volume."""
    def tag(kind, held):
        return struct.pack(">hH", kind, len(held)) + held + b"\0" * (len(held) % 2)

    def unicode(text):
        return struct.pack(">H", len(text)) + text.encode("utf-16-be")
    folders = (app, "Contents", "Resources")
    # The numbers and dates of the volume, the folder and the file are left at nothing: a new image has new ones.
    head = struct.pack(">H28sI2sHI64sII4s4shhIH10s", 0, pascal(volume, 28), 0, b"H+", 5, 0, pascal(picture, 64), 0, 0,
                       b"", b"", -1, -1, 0, 0, b"")
    tags = (tag(0, folders[-1].encode("ascii")) + tag(2, ":".join((volume, *folders, picture)).encode("ascii"))
            + tag(14, unicode(picture)) + tag(15, unicode(volume))
            + tag(18, "/".join(("", *folders, picture)).encode("ascii") + b"\0") + tag(19, f"/Volumes/{volume}".encode("ascii")))
    end = struct.pack(">hH", -1, 0)
    return struct.pack(">4sHH", b"", 8 + len(head) + len(tags) + len(end), 2) + head + tags + end


def record(name, code, kind, held):
    """One thing said about a file, or with the name "." about the window itself."""
    return struct.pack(">I", len(name)) + name.encode("utf-16-be") + code + kind + held


def blob(held):
    return struct.pack(">I", len(held)) + held


def said(volume, app, plan):
    """Everything the layout says, in the order the Finder keeps it: by name, then by code."""
    wide, tall = plan["size"]
    window = {"ContainerShowSidebar": False, "ShowPathbar": False, "ShowSidebar": False, "ShowStatusBar": False, "ShowTabView": False,
              "ShowToolbar": False, "WindowBounds": f"{{{{{CORNER[0]}, {CORNER[1]}}}, {{{wide}, {tall + plan['title']}}}}}"}
    view = {"arrangeBy": "none", "backgroundColorRed": 1.0, "backgroundColorGreen": 1.0, "backgroundColorBlue": 1.0,
            "backgroundImageAlias": alias(volume, app, PICTURE.name), "backgroundType": 2, "gridOffsetX": 0.0, "gridOffsetY": 0.0,
            "gridSpacing": 100.0, "iconSize": float(plan["icon"]), "labelOnBottom": True, "showIconPreview": True, "showItemInfo": False,
            "textSize": float(plan["text"]), "viewOptionsVersion": 1}

    def place(name, where):
        return record(name, b"Iloc", b"blob", blob(struct.pack(">II8s", *where, b"\xff" * 6 + b"\0\0")))
    icons = {"Applications": plan["applications"], app: plan["app"]}
    return [record(".", b"bwsp", b"blob", blob(plistlib.dumps(window, fmt=plistlib.FMT_BINARY))),
            record(".", b"icvp", b"blob", blob(plistlib.dumps(view, fmt=plistlib.FMT_BINARY))),
            record(".", b"vSrn", b"long", struct.pack(">I", 1)),
            *(place(name, icons[name]) for name in sorted(icons, key=str.lower))]


def free(taken):
    """For each power of two the places of the free blocks of that length, given the blocks that are `taken`."""
    lists = [[] for _ in range(POWERS)]

    def look(start, power):
        lying = [block for block in taken if start < block[0] + (1 << block[1]) and block[0] < start + (1 << power)]
        if not lying:
            lists[power].append(start)
        elif (start, power) not in lying:
            look(start, power - 1)
            look(start + (1 << power - 1), power - 1)
    look(0, LAST)
    return lists


def layout(volume, app):
    """The layout file for a disk image called `volume` that holds `app` beside a link called Applications."""
    records = said(volume, app, json.loads(PLAN.read_text(encoding="utf8")))
    leaf = struct.pack(">II", 0, len(records)) + b"".join(records)
    if len(leaf) > 1 << LEAF[1]:
        raise ValueError("The layout does not fit into its one block.")
    # The blocks by number: the book of blocks, the tree, and the tree's only leaf.
    addresses = [place | power for place, power in (BOOK, TREE, LEAF)]
    tree = struct.pack(">IIIII", 2, 0, len(records), 1, 1 << LEAF[1])
    book = struct.pack(">II", len(addresses), 0) + struct.pack(f">{ADDRESSES}I", *addresses, *[0] * (ADDRESSES - len(addresses)))
    book += struct.pack(">I", 1) + b"\4DSDB" + struct.pack(">I", 1)
    # The header is no block of its own, but nothing else may lie there.
    for places in free([(0, 5), BOOK, TREE, LEAF]):
        book += struct.pack(f">I{len(places)}I", len(places), *places)
    file = bytearray(BEFORE + LEAF[0] + (1 << LEAF[1]))
    header = struct.pack(">I4sIII", 1, b"Bud1", BOOK[0], 1 << BOOK[1], BOOK[0])
    for start, held in ((0, header), (BEFORE + TREE[0], tree), (BEFORE + BOOK[0], book), (BEFORE + LEAF[0], leaf)):
        file[start:start + len(held)] = held
    return bytes(file)
