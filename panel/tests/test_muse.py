"""Muse in the panel: its own face, where it is offered, and its sound. All of it from made-up files."""
import base64
import json
from pathlib import Path
import struct
import sys
import tempfile
import time
import unittest
from unittest.mock import patch
import zlib

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import service  # noqa: E402  first: it puts the shared modules on the path
import panel_first  # noqa: E402
import panel_muse  # noqa: E402
import panel_prefs  # noqa: E402
import muse  # noqa: E402
import system  # noqa: E402
from test_service import Folder, setUpModule  # noqa: E402,F401

MUSE = service.IDS.index("muse")
FACE = {"picture": "data:image/png;base64,AA=="}


def png(side):
    """A plain square picture."""
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    rows = (b"\0" + b"\x80\x40\xc0" * side) * side
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", side, side, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


class Portrait(unittest.TestCase):
    def setUp(self):
        self.folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.made = []
        self.portrait = panel_muse.Portrait(self.folder, lambda data, side: self.made.append(data) or png(2))

    def write(self, data=b"made up", **more):
        path = self.folder / muse.PICTURE
        path.write_text(json.dumps({"type": "image/webp", "base64": base64.b64encode(data).decode(), **more}), "utf8")
        return path

    def test_the_picture_is_made_small_and_handed_over_as_the_page_can_show_it(self):
        self.write()
        self.assertTrue(self.portrait()["picture"].startswith("data:image/png;base64,"))
        self.assertEqual(self.made, [b"made up"])

    def test_it_is_made_again_only_when_the_user_gave_their_muse_another_look(self):
        self.write()
        self.portrait(), self.portrait()
        self.write(b"another look")
        self.portrait(), self.portrait()
        self.assertEqual(self.made, [b"made up", b"another look"])

    def test_without_a_picture_that_can_be_used_there_is_none(self):
        self.assertIsNone(self.portrait())  # Nobody gave it a look: that is no error.
        for text in ("{half", "[]", '{"base64": 5}', '{"base64": "***"}', '{"base64": ""}'):
            (self.folder / muse.PICTURE).write_text(text, "utf8")
            with self.assertRaises(ValueError, msg=text):
                self.portrait()
        self.write(b"x" * panel_muse.LARGEST)
        with self.assertRaises(ValueError):
            self.portrait()
        self.assertEqual(self.made, [])

    def test_one_that_could_not_be_made_small_is_tried_a_few_times_and_then_left_alone(self):
        self.write()
        for made in (None, b"no picture"):
            tried = []
            portrait = panel_muse.Portrait(self.folder, lambda data, side, made=made, tried=tried: tried.append(1) or made)
            for _ in range(panel_muse.TRIES + 3):
                with self.assertRaises(ValueError):
                    portrait()
            self.assertEqual(len(tried), panel_muse.TRIES)

    def test_one_failure_does_not_cost_the_face(self):
        self.write()
        answers = [None, png(2)]
        portrait = panel_muse.Portrait(self.folder, lambda data, side: answers.pop(0))
        with self.assertRaises(ValueError):
            portrait()
        self.assertTrue(portrait()["picture"])

    def test_where_the_system_is_not_known_to_keep_one_there_is_none(self):
        with patch.object(muse, "CACHE", None):
            self.assertIsNone(panel_muse.Portrait()())

    @unittest.skipUnless(sys.platform == "darwin", "macOS makes it small")
    def test_macos_makes_a_large_picture_small_and_refuses_what_is_none(self):
        small = system.small_picture(png(300), 96)
        self.assertEqual(struct.unpack(">II", small[16:24]), (96, 96))
        self.assertIsNone(system.small_picture(b"no picture at all", 96))


class InThePanel(Folder):
    def muse(self, portrait, **prefs):
        (self.folder / "panel.json").write_text(json.dumps({"visible": ["Muse"], **prefs}), "utf8")
        return service.Service(self.folder, figures={}, roster=list, asking={}, portrait=portrait)

    def test_every_reply_of_muse_names_the_face_and_the_face_comes_once(self):
        for at in range(2):
            self.note(MUSE, f"m:a{at}", time.time() - at)
        snapshot = self.muse(lambda: FACE).snapshot()
        self.assertEqual([reply["app"] for reply in snapshot["replies"]], ["muse", "muse"])
        self.assertEqual([reply["bot"] for reply in snapshot["replies"]], [{"id": "muse", "face": "muse:own"}] * 2)
        self.assertEqual(snapshot["faces"], {"muse:own": FACE})

    def test_without_a_face_the_reply_stands_beside_the_apps_mark(self):
        self.note(MUSE, "m:a1", time.time())
        snapshot = self.muse(lambda: None).snapshot()
        self.assertEqual(([reply["bot"] for reply in snapshot["replies"]], snapshot["faces"]), ([None], {}))

    def test_the_face_is_not_looked_for_before_muse_has_spoken_or_while_it_is_not_connected(self):
        asked = []
        self.muse(lambda: asked.append(1)).snapshot()
        self.note(MUSE, "m:a1", time.time())
        self.muse(lambda: asked.append(1), visible=["Grok"]).snapshot()
        self.assertEqual(asked, [])

    def test_a_face_that_cannot_be_read_leaves_the_replies(self):
        def broken():
            raise OSError("gone")
        self.note(MUSE, "m:a1", time.time())
        with self.assertLogs(level="WARNING"):
            self.assertEqual([reply["bot"] for reply in self.muse(broken).snapshot()["replies"]], [None])

    def test_muse_is_shown_only_where_the_system_is_known_to_keep_its_chat(self):
        for there in (True, False):
            with patch.object(muse, "CACHE", self.folder if there else None):
                self.assertEqual("muse" in [app["id"] for app in self.service().snapshot()["apps"]], there)
                self.assertEqual("muse" in [app["id"] for app in panel_first.offered({}, [True] * len(service.IDS))], there)

    def test_it_has_no_usage_and_asks_nobody(self):
        subject = self.muse(lambda: None)
        self.assertIsNone(subject.usage_route("muse"))
        self.assertNotIn("muse", subject.snapshot()["usage"])


class Sound(Folder):
    def test_a_sound_chosen_for_muse_is_kept_and_leaves_the_others_theirs(self):
        subject = self.service(visible=["Muse"])
        subject.save({"tones": {"muse": "drum", "hermes": "water", "grok": "wood"}})
        tones = self.service().snapshot()["settings"]["tones"]
        self.assertEqual((tones["muse"], tones["hermes"], tones["grok"]), ("drum", "water", "wood"))

    def test_the_settings_still_make_sense_to_a_howlbox_that_knows_five_apps(self):
        # That one takes a list of six for the sounds of a panel that had Kimi and ZCode, and would mix them up.
        kept = panel_prefs.merged({}, {"tones": {"muse": "drum", "hermes": "water"}})
        self.assertEqual(kept["tones"], ["wood", "water", "strings", "water", "pulse"])


if __name__ == "__main__":
    unittest.main()
