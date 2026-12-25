"""The pictures of the disk image, the window's and the app's icon, and the script that draws them. No Chrome is started."""
import importlib.util
import json
from pathlib import Path
from queue import Queue
import re
import socket
import struct
import subprocess
import tempfile
from threading import Thread
import unittest
from unittest.mock import Mock, patch
from zlib import crc32, decompress

import build_macos
import disk_window


def drawing():
    """The script that draws the pictures. It lies beside them, outside the folders the tests import from."""
    spec = importlib.util.spec_from_file_location("draw", disk_window.IMAGE / "draw.py")
    draw = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(draw)
    return draw


def channel(png, which):
    """One of the four channels of a PNG with eight bits each, as its rows. Each is packed on its own, so the others can wait."""
    wide, tall = struct.unpack(">II", png[16:24])
    at, packed = 8, b""
    while at < len(png):
        long = struct.unpack_from(">I", png, at)[0]
        packed += png[at + 8:at + 8 + long] if png[at + 4:at + 8] == b"IDAT" else b""
        at += 12 + long
    data, above, rows = decompress(packed), bytes(wide), []
    for start in range(0, tall * (4 * wide + 1), 4 * wide + 1):
        way, row, left, corner = data[start], bytearray(data[start + 1 + which:start + 1 + 4 * wide:4]), 0, 0
        for x, up in enumerate(above):
            nearest = min((left, up, corner), key=lambda side: abs(left + up - corner - side)) if way == 4 else 0
            left = row[x] = (row[x] + (0, left, up, (left + up) // 2, nearest)[way]) & 255
            corner = up
        rows.append(bytes(row))
        above = rows[-1]
    return rows


class Pictures(unittest.TestCase):
    def frames(self):
        """Every frame unpacked, as its rows of steps on the ramp from the ground to the ink."""
        chunks = self.chunks()
        wide, tall = struct.unpack(">II", chunks[0][1][:8])
        unpacked = [decompress(held if name == "IDAT" else held[4:]) for name, held in chunks if name in ("IDAT", "fdAT")]
        for frame in unpacked:
            self.assertEqual(len(frame), (wide + 1) * tall)
            self.assertEqual(frame[::wide + 1], bytes(tall), "a row that says something was done to it")
        return [[frame[at + 1:at + 1 + wide] for at in range(0, len(frame), wide + 1)] for frame in unpacked]

    def chunks(self):
        """The parts of the window's moving PNG, in order, each checked against its own checksum."""
        data, at, found = disk_window.PICTURE.read_bytes(), 8, []
        self.assertEqual(data[:8], b"\x89PNG\r\n\x1a\n")
        while at < len(data):
            long = struct.unpack_from(">I", data, at)[0]
            self.assertEqual(crc32(data[at + 4:at + 8 + long]), struct.unpack_from(">I", data, at + 8 + long)[0])
            found.append((data[at + 4:at + 8].decode("ascii"), data[at + 8:at + 8 + long]))
            at += 12 + long
        return found

    def test_the_picture_fills_the_window_at_two_pixels_to_a_point(self):
        parts = dict(reversed(self.chunks()))
        plan = json.loads(disk_window.PLAN.read_text("utf8"))
        self.assertEqual(struct.unpack(">II", parts["IHDR"][:8]), (2 * plan["size"][0], 2 * (plan["size"][1] + plan["spare"])))
        across, down, unit = struct.unpack(">IIB", parts["pHYs"])
        self.assertEqual((round(across * .0254), round(down * .0254), unit), (144, 144, 1))

    def test_the_picture_moves_a_few_times_and_then_rests(self):
        chunks = self.chunks()
        frames, times = struct.unpack(">II", dict(chunks)["acTL"])
        control = [struct.unpack(">IIIIIHHBB", held) for name, held in chunks if name == "fcTL"]
        self.assertEqual(len(control), frames)
        self.assertTrue(1 <= times <= 10, "a window left open must not go on moving for ever")
        self.assertEqual(len({(frame[5], frame[6]) for frame in control}), 1, "the Finder gives every frame the time of the first")
        # The first frame is what a system shows that plays none of them, the last what the window rests on.
        data = [held if name == "IDAT" else held[4:] for name, held in chunks if name in ("IDAT", "fdAT")]
        self.assertEqual(data[0], data[-1])
        silence = next(index for index, frame in enumerate(data) if frame != data[0])
        self.assertGreater(silence * control[0][5] / control[0][6], 2, "between two howls it is still")
        self.assertGreater(len(set(data)), 12)

    def test_the_frames_are_numbered_without_a_gap_and_every_chunk_is_whole(self):
        numbers = [struct.unpack(">I", held[:4])[0] for name, held in self.chunks() if name in ("fcTL", "fdAT")]
        self.assertEqual(numbers, list(range(len(numbers))))

        names = [name for name, _ in self.chunks()]
        self.assertEqual(names[:6], ["IHDR", "pHYs", "acTL", "PLTE", "fcTL", "IDAT"])
        self.assertEqual(names[6:], ["fcTL", "fdAT"] * ((len(names) - 7) // 2) + ["IEND"])

    def test_the_word_and_the_bars_for_the_names_stand_in_the_still_window(self):
        still, plan = self.frames()[0], json.loads(disk_window.PLAN.read_text("utf8"))
        (app, middle), (folder, _) = plan["app"], plan["applications"]
        # The word lies between the icons. Its letters are seven bars high, which no other typeface has.
        rows = [max(row[2 * (app + 80):2 * (folder - 80)]) > 60 for row in still[2 * (middle - 60):2 * (middle + 60)]]
        self.assertEqual(sum(now and not before for before, now in zip([False, *rows], rows)), 7)
        across = [max(column) > 60 for column in zip(*still[2 * (middle - 60):2 * (middle + 60)])]
        for start in range(2 * (app + 100), 2 * (folder - 100), 80):
            self.assertTrue(any(across[start:start + 80]), f"nothing of the word at {start // 2}")
        for x in (app, folder):
            self.assertGreater(min(still[2 * (middle + 83)][2 * x - 50:2 * x + 50]), 120, "the Finder writes the name in black")

    def test_the_sound_leaves_the_figure_and_goes_to_the_folder(self):
        frames = self.frames()

        def heard(frame):
            """How far across the window the sound is, on the average, in the rows above the word."""
            places = [x for row, still in zip(frame[:180:9], frames[0][:180:9]) for x, (now, then) in enumerate(zip(row, still)) if now != then]
            return sum(places) / len(places) if places else None
        way = [place for place in map(heard, frames[::3]) if place is not None]
        self.assertGreater(len(way), 5)
        self.assertLess(way[0], 600)
        self.assertGreater(way[-1], 1200)

    def test_the_pictures_were_drawn_from_what_lies_here_now(self):
        draw = drawing()
        self.assertEqual(draw.STAMP.read_text("utf8").strip(), draw.stamp(), "run scripts/macos/image/draw.py and commit what it draws")

    def test_the_picture_holds_no_words(self):
        page = (disk_window.PLAN.parent / "window.html").read_text("utf8")
        body = re.sub(r"<!--.*?-->|<[^>]+>", "", page[page.index("<body>"):], flags=re.DOTALL)
        self.assertEqual(body.strip(), "", "whoever drags the app needs none; what macOS asks later is told in the README")

    def test_the_icon_is_a_large_square_with_a_see_through_ground(self):
        data = build_macos.PICTURE.read_bytes()
        self.assertEqual(data[:8], b"\x89PNG\r\n\x1a\n")
        self.assertEqual(struct.unpack(">IIBB", data[16:26]), (1024, 1024, 8, 6))

    def test_the_figure_stands_on_a_tile_with_the_corners_of_a_macs_icons(self):
        data = build_macos.PICTURE.read_bytes()
        alpha, green = channel(data, 3), channel(data, 1)
        self.assertEqual({alpha[y][x] for x in (0, 1023) for y in (0, 1023)}, {0})
        self.assertEqual({alpha[104][512], alpha[919][512], alpha[512][104], alpha[512][919], alpha[512][512]}, {255})
        # On the way in from the corner a tile with square corners would begin at 100, ours does at 145, and one with plain
        # round corners, as a Chrome that does not know `corner-shape` draws it, at 154.
        self.assertEqual((alpha[135][135], alpha[149][149]), (0, 255))
        self.assertGreater(sum(sum(value > 200 for value in row) for row in green), 20000, "the figure and its lit keys")


class Drawing(unittest.TestCase):
    """What the script does when Chrome fails it."""

    WHOLE = b"\x89PNG\r\n\x1a\n made up \0\0\0\0IEND\xaeB`\x82"

    def setUp(self):
        self.draw = drawing()
        self.folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.page = Mock()
        self.enterContext(patch.object(self.draw.subprocess, "Popen", return_value=self.page))

    def window(self, *handed):
        drawn = Queue()
        for picture in handed:
            drawn.put(picture)
        return self.draw.window(self.folder, "http://127.0.0.1", drawn)

    def test_a_picture_that_comes_in_half_is_refused(self):
        server = self.draw.ThreadingHTTPServer(("127.0.0.1", 0), self.draw.Quiet)
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        server.drawn = Queue()
        Thread(target=server.serve_forever, daemon=True).start()
        with socket.create_connection(server.server_address) as sender:
            sender.sendall(b"PUT /drawn HTTP/1.1\r\nContent-Length: %d\r\n\r\n" % len(self.WHOLE) + self.WHOLE[:-9])
        with self.assertRaisesRegex(SystemExit, "no whole picture"):
            self.window(server.drawn.get(timeout=10))
        self.assertEqual(self.window(self.WHOLE), self.WHOLE)

    def test_a_page_that_will_not_end_is_ended(self):
        self.page.wait.side_effect = [subprocess.TimeoutExpired("chrome", 5), 0]
        self.assertEqual(self.window(self.WHOLE), self.WHOLE)
        self.assertIsNotNone(self.page.wait.call_args_list[0].kwargs.get("timeout"), "without a limit it would wait for ever")
        self.page.kill.assert_called_once_with()

    def test_an_icon_that_was_written_counts_though_chrome_hung_on_its_way_out(self):
        def hang(*_, **options):
            (self.folder / "icon.png").write_bytes(written)
            raise subprocess.TimeoutExpired("chrome", options["timeout"])
        with patch.object(self.draw.subprocess, "run", side_effect=hang):
            written = self.WHOLE
            self.assertEqual(self.draw.icon(self.folder, "http://127.0.0.1"), self.WHOLE)
            written = self.WHOLE[:-9]
            with self.assertRaisesRegex(SystemExit, "no whole picture"):
                self.draw.icon(self.folder, "http://127.0.0.1")

    def test_the_pictures_there_are_stay_when_one_of_the_new_ones_fails(self):
        for name in ("icon.png", "window.png", "drawn.sha256"):
            (self.folder / name).write_bytes(b"good")
        with patch.multiple(self.draw, ROOT=self.folder, HERE=self.folder, STAMP=self.folder / "drawn.sha256",
                            icon=Mock(return_value=self.WHOLE), window=Mock(side_effect=SystemExit("no whole picture"))):
            with self.assertRaises(SystemExit):
                self.draw.main()
        self.assertEqual({path.read_bytes() for path in self.folder.iterdir()}, {b"good"})


if __name__ == "__main__":
    unittest.main()
