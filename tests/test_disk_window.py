"""The window a disk image opens with: its layout, and what is staged for it. Nothing is built, so this runs on any system."""
import json
from pathlib import Path
import plistlib
import struct
import tempfile
import unittest
from unittest.mock import patch

import build_macos
import disk_window

# A kind of record whose length is not written before it, and how long it is.
FIXED = {b"long": 4, b"shor": 4, b"bool": 1, b"type": 4}


def records(data):
    """What a layout file says, read the way the Finder does: from its header to the list of blocks, the tree and its one leaf."""
    def number(at):
        return struct.unpack_from(">I", data, at)[0]

    def block(address):
        start = 4 + (address & ~0x1F)
        return start, 1 << (address & 0x1F)
    if (number(0), data[4:8]) != (1, b"Bud1") or number(8) != number(16):
        raise AssertionError("no layout file")
    book = 4 + number(8)
    count = number(book)
    addresses = [number(book + 8 + 4 * index) for index in range(count)]
    contents = book + 8 + 4 * 256
    if data[contents:contents + 9] != b"\0\0\0\1\4DSDB":
        raise AssertionError("no tree in the list of contents")
    tree, _ = block(addresses[number(contents + 9)])
    leaf, size = block(addresses[number(tree)])
    if number(leaf) != 0:
        raise AssertionError("the root is no leaf")
    at, found = leaf + 8, {}
    for _ in range(number(leaf + 4)):
        long = 2 * number(at)
        name = data[at + 4:at + 4 + long].decode("utf-16-be")
        at += 4 + long
        code, kind = data[at:at + 4], data[at + 4:at + 8]
        at += 8
        held = FIXED.get(kind)
        if held is None:
            held = number(at)
            at += 4
        found[name, code.decode()] = data[at:at + held]
        at += held
    if list(found) != sorted(found, key=lambda key: (key[0].lower(), key[1])):
        raise AssertionError("the leaf is not in the Finder's order")
    if at > leaf + size or len(found) != number(tree + 8):
        raise AssertionError("the leaf holds more than its block, or not what the tree counts")
    return found, addresses


class Layout(unittest.TestCase):
    def setUp(self):
        self.data = disk_window.layout(build_macos.NAME, f"{build_macos.NAME}.app")
        self.found, self.addresses = records(self.data)
        self.plan = json.loads(disk_window.PLAN.read_text("utf8"))

    def test_the_app_and_the_folder_stand_where_the_picture_leaves_room_for_them(self):
        places = {name: struct.unpack(">II", held[:8]) for (name, code), held in self.found.items() if code == "Iloc"}
        self.assertEqual(places, {"Howlbox.app": tuple(self.plan["app"]), "Applications": tuple(self.plan["applications"])})
        self.assertLess(places["Howlbox.app"][0], places["Applications"][0], "the app is dragged from left to right")
        self.assertEqual(places["Howlbox.app"][1], places["Applications"][1])

    def test_the_window_is_as_large_as_its_picture_and_shows_nothing_else(self):
        window = plistlib.loads(self.found[".", "bwsp"])
        wide, tall = self.plan["size"]
        self.assertTrue(window["WindowBounds"].endswith(f"{{{wide}, {tall + self.plan['title']}}}}}"), window["WindowBounds"])
        self.assertEqual({name for name, shown in window.items() if name.startswith(("Show", "Container")) and shown}, set())

    def test_the_icons_are_large_stay_put_and_stand_before_the_picture(self):
        view = plistlib.loads(self.found[".", "icvp"])
        self.assertEqual((view["iconSize"], view["arrangeBy"], view["backgroundType"]), (float(self.plan["icon"]), "none", 2))
        picture = view["backgroundImageAlias"]
        self.assertEqual(struct.unpack_from(">HH", picture, 4), (len(picture), 2))
        self.assertIn(b"/Howlbox.app/Contents/Resources/window.png\0", picture)
        self.assertIn(b"/Volumes/Howlbox", picture)

    def test_it_names_nothing_of_the_computer_it_was_made_on(self):
        for spelt in ("utf8", "utf-16-be"):
            for told in ("/Users", "/home", "/private", "/tmp", "Macintosh", ".dmg"):
                self.assertNotIn(told.encode(spelt), self.data, told)

    def test_it_is_the_same_every_time(self):
        self.assertEqual(self.data, disk_window.layout(build_macos.NAME, f"{build_macos.NAME}.app"))

    def test_an_app_that_comes_before_applications_in_the_alphabet_is_written_before_it(self):
        found, _ = records(disk_window.layout("Agent Inbox", "Agent Inbox.app"))
        self.assertEqual([name for name, code in found if code == "Iloc"], ["Agent Inbox.app", "Applications"])

    def test_a_name_the_layout_has_no_room_for_stops_the_build(self):
        self.assertTrue(records(disk_window.layout("A" * 27, "Howlbox.app")))
        with self.assertRaisesRegex(ValueError, "Too long a name"):
            disk_window.layout("A" * 28, "Howlbox.app")

    def test_its_blocks_and_what_is_free_fill_the_file_without_lying_over_each_other(self):
        taken = [(address & ~0x1F, 1 << (address & 0x1F)) for address in self.addresses]
        book = 4 + struct.unpack_from(">I", self.data, 8)[0]
        at = book + 8 + 4 * 256 + 4 + 5 + 4
        for power in range(32):
            count = struct.unpack_from(">I", self.data, at)[0]
            taken += [(offset, 1 << power) for offset in struct.unpack_from(f">{count}I", self.data, at + 4)]
            at += 4 + 4 * count
        end = 32
        for start, size in sorted(taken):
            self.assertEqual((start, start % size), (end, 0))
            end = start + size
        self.assertEqual(end, 1 << 31)


class Staging(unittest.TestCase):
    def test_the_disk_image_is_made_from_the_app_the_link_and_the_layout_and_nothing_else(self):
        folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        try:
            (folder / "link").symlink_to(folder)
        except OSError:
            self.skipTest("this account may not make links")
        app = folder / "Howlbox.app"
        app.mkdir()
        asked = []

        def run(*command, **options):
            asked.append([str(part) for part in command])
            if "ditto" in asked[-1][0]:
                Path(command[-1]).mkdir()
        with patch.object(build_macos, "run", side_effect=run), patch.object(build_macos, "WORK", folder / "work"):
            build_macos.disk_image(app, folder / "Howlbox.dmg")
        stage = folder / "work" / "image"
        self.assertEqual({path.name for path in stage.iterdir()}, {"Howlbox.app", "Applications", ".DS_Store"})
        self.assertEqual((stage / ".DS_Store").read_bytes(), disk_window.layout("Howlbox", "Howlbox.app"))
        self.assertIn("HFS+", asked[-1])


if __name__ == "__main__":
    unittest.main()
