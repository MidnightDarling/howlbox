"""Putting the app into Applications: with made-up apps, in throwaway folders, and never in the real Applications."""
import os
from pathlib import Path
import plistlib
import subprocess
import sys
import tempfile
import time
from types import SimpleNamespace
import unittest
from unittest.mock import patch

PANEL = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PANEL))
import panel_place as place


def made_up(folder, version="2.1.0", identifier=place.IDENTIFIER, name="Howlbox.app", words="new"):
    app = folder / name
    (app / "Contents" / "MacOS").mkdir(parents=True)
    (app / "Contents" / "Info.plist").write_bytes(plistlib.dumps({"CFBundleIdentifier": identifier, "CFBundleShortVersionString": version, "CFBundleExecutable": "Howlbox"}))
    program = app / "Contents" / "MacOS" / "Howlbox"
    program.write_text(f"#!/bin/sh\necho {words}\n", "utf8")
    program.chmod(0o755)
    return app


def words(app):
    return (app / "Contents" / "MacOS" / "Howlbox").read_text("utf8").split()[-1]


class Case(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.image, self.applications, self.home, self.bin = (self.root / name for name in ("image", "Applications", "home", "bin"))
        for folder in (self.image, self.applications, self.bin):
            folder.mkdir()
        self.app = made_up(self.image)
        self.quit, self.open, self.opened = [], False, []
        # Copying and the seal are the system's own tools; `Sealed` below tries them for real.
        self.enterContext(patch.object(place, "copy", self.copy))
        self.enterContext(patch.object(place, "sealed", lambda app: True))
        self.enterContext(patch.object(place, "seal", lambda app: "one and the same"))
        self.freed = []
        self.enterContext(patch.object(place, "free", self.freed.append))
        self.enterContext(patch.object(place, "discard", self.discard))
        self.enterContext(patch.object(place, "running", lambda app: [app] if self.open else []))
        self.enterContext(patch.object(place, "ended", lambda programs: self.quit.extend(programs) or True))
        self.enterContext(patch.object(place, "open_app", self.opened.append))

    @staticmethod
    def copy(app, new):
        import shutil

        shutil.copytree(app, new, symlinks=True)

    def discard(self, app):
        app.rename(self.bin / f"{len(list(self.bin.iterdir()))} {app.name}")

    def put(self):
        return place.put(self.app, place.destination([self.applications, self.home]))

    def refused(self, why):
        with self.assertRaises(place.Refused) as told:
            self.put()
        self.assertEqual(told.exception.why, why)
        return told.exception

    def names(self):
        return sorted(path.name for path in self.applications.iterdir())


class Where(Case):
    def test_it_goes_into_the_first_folder_that_can_be_written(self):
        self.assertEqual(place.destination([self.applications, self.home]), self.applications)

    @unittest.skipIf(sys.platform == "win32", "a folder is not closed this way there")
    def test_who_may_not_write_applications_has_it_in_their_own(self):
        self.applications.chmod(0o500)
        self.addCleanup(self.applications.chmod, 0o700)
        with patch.object(place.os, "access", lambda path, mode: path != self.applications):
            self.assertEqual(place.destination([self.applications, self.home]), self.home)

    def test_one_that_is_there_already_says_where(self):
        self.home.mkdir()
        made_up(self.home, "2.0.0")
        self.assertEqual(place.destination([self.applications, self.home]), self.home)

    def test_an_app_of_somebody_elses_is_not_ours(self):
        made_up(self.applications, identifier="org.example.other")
        self.assertEqual(place.destination([self.applications, self.home]), self.applications)


class Putting(Case):
    def test_the_first_time_it_is_simply_there(self):
        self.assertEqual(self.put(), self.applications / "Howlbox.app")
        self.assertEqual((self.names(), words(self.applications / "Howlbox.app"), list(self.bin.iterdir())), (["Howlbox.app"], "new", []))

    def test_a_folder_that_is_not_there_yet_is_made(self):
        self.assertEqual(place.put(self.app, self.home), self.home / "Howlbox.app")

    def test_the_one_before_is_ended_and_goes_to_the_trash(self):
        old, self.open = made_up(self.applications, "2.0.0", words="old"), True
        self.put()
        self.assertEqual((self.names(), words(self.applications / "Howlbox.app"), self.quit), (["Howlbox.app"], "new", [old]))
        self.assertEqual([words(app) for app in self.bin.iterdir()], ["old"])

    def test_the_same_version_is_exchanged_too(self):
        made_up(self.applications, "2.1.0", words="old")
        self.put()
        self.assertEqual(words(self.applications / "Howlbox.app"), "new")

    def test_versions_are_compared_as_numbers(self):
        made_up(self.applications, "2.0.10", words="old")
        self.put()
        self.assertEqual(words(self.applications / "Howlbox.app"), "new")

    def test_a_newer_one_is_left_alone_and_named(self):
        made_up(self.applications, "2.10.0", words="old")
        self.assertEqual(self.refused(place.NEWER).version, "2.10.0")
        self.assertEqual((self.names(), words(self.applications / "Howlbox.app"), self.quit), (["Howlbox.app"], "old", []))

    def test_somebody_elses_app_of_that_name_is_left_alone(self):
        made_up(self.applications, identifier="org.example.other", words="theirs")
        self.refused(place.OTHER)
        self.assertEqual((self.names(), words(self.applications / "Howlbox.app")), (["Howlbox.app"], "theirs"))

    def test_a_link_that_leads_nowhere_is_left_alone(self):
        try:
            (self.applications / "Howlbox.app").symlink_to(self.root / "nowhere")
        except OSError:
            self.skipTest("this account may not make links")
        self.refused(place.OTHER)
        self.assertTrue((self.applications / "Howlbox.app").is_symlink())

    def test_one_that_does_not_end_is_not_exchanged(self):
        made_up(self.applications, "2.0.0", words="old")
        self.open = True
        with patch.object(place, "ended", lambda programs: False):
            self.refused(place.RUNNING)
        self.assertEqual((self.names(), words(self.applications / "Howlbox.app")), (["Howlbox.app"], "old"))

    def test_two_at_once_do_not_get_into_each_others_copy(self):
        made_up(self.applications, "2.0.0", words="old")
        copies = []

        def slow(app, new):
            self.copy(app, new)
            copies.append(new)
            if len(copies) == 1:
                self.put()
        with patch.object(place, "copy", slow):
            self.put()
        self.assertEqual((len({new.parent for new in copies}), self.names(), words(self.applications / "Howlbox.app")), (2, ["Howlbox.app"], "new"))

    def test_nothing_is_cleared_away_that_this_install_did_not_make_itself(self):
        # Whoever keeps a copy under such a name keeps it, however old it is and whatever is in it.
        long_ago = time.time() - 30 * 24 * 3600
        for name in (".Howlbox-backup", ".Howlbox-ab12cd34"):
            made_up(self.applications / name, "2.0.0", words="kept")
            os.utime(self.applications / name, (long_ago, long_ago))
        self.put()
        self.assertEqual(self.names(), [".Howlbox-ab12cd34", ".Howlbox-backup", "Howlbox.app"])
        self.assertEqual(words(self.applications / ".Howlbox-backup" / "Howlbox.app"), "kept")

    def test_what_somebody_keeps_there_stays_when_the_install_fails_as_well(self):
        kept = made_up(self.applications / ".Howlbox-backup", "2.0.0", words="kept")
        os.utime(kept.parent, (time.time() - 7200,) * 2)
        for why, error in ((place.KEPT, OSError("made up")), (place.STUCK, subprocess.TimeoutExpired("ditto", 30))):
            with self.subTest(why=why), patch.object(place, "copy", side_effect=error):
                self.refused(why)
                self.assertEqual((self.names(), words(kept)), ([".Howlbox-backup"], "kept"))

    def meanwhile(self, happens):
        """Install while something `happens` between the first look at what is there and the exchange."""
        def slow(app, new):
            self.copy(app, new)
            happens()
        return patch.object(place, "copy", slow)

    def test_a_newer_one_that_came_while_this_one_was_copied_stays(self):
        old = made_up(self.applications, "2.0.0", words="old")

        def another():
            old.rename(self.bin / "0 old.app")
            made_up(self.applications, "3.0.0", words="newer")
        with self.meanwhile(another):
            self.assertEqual(self.refused(place.NEWER).version, "3.0.0")
        self.assertEqual((self.names(), words(self.applications / "Howlbox.app"), self.quit), (["Howlbox.app"], "newer", []))

    def test_somebody_elses_app_that_came_while_this_one_was_copied_stays(self):
        with self.meanwhile(lambda: made_up(self.applications, identifier="org.example.other", words="theirs")):
            self.refused(place.OTHER)
        self.assertEqual((self.names(), words(self.applications / "Howlbox.app")), (["Howlbox.app"], "theirs"))

    @unittest.skipIf(sys.platform == "win32", "nothing is installed there")
    def test_while_another_install_exchanges_the_app_this_one_waits_and_then_gives_up(self):
        made_up(self.applications, "2.0.0", words="old")
        with patch.object(place, "TURN", .05), patch.object(place, "AGAIN", .01), place.alone(self.applications):
            self.refused(place.STUCK)
        self.assertEqual((self.names(), words(self.applications / "Howlbox.app"), self.quit), (["Howlbox.app"], "old", []))
        self.put()
        self.assertEqual((self.names(), words(self.applications / "Howlbox.app")), (["Howlbox.app"], "new"))

    def test_a_version_that_is_none_is_never_part_of_a_name(self):
        for told in ("", "../../2.0", "1" * 300, "2.0\n", "two"):
            with self.subTest(told=told):
                old = made_up(self.root / f"odd {len(list(self.root.iterdir()))}", told)
                self.assertEqual(place.version(old), ("unknown", ()))


class GoingWrong(Case):
    """Whatever goes wrong, what was there before is still there, and nothing else is."""

    def setUp(self):
        super().setUp()
        self.old, self.open = made_up(self.applications, "2.0.0", words="old"), True

    def unchanged(self):
        self.refused(place.KEPT)
        self.assertEqual((self.names(), words(self.applications / "Howlbox.app")), (["Howlbox.app"], "old"))

    def test_a_copy_that_breaks_off(self):
        def half(app, new):
            self.copy(app, new)
            raise subprocess.CalledProcessError(1, "ditto")
        with patch.object(place, "copy", half):
            self.unchanged()
        self.assertEqual(self.quit, [])

    def test_a_copy_whose_seal_does_not_hold(self):
        with patch.object(place, "sealed", lambda app: False):
            self.unchanged()
        self.assertEqual(self.quit, [])

    def test_the_one_before_may_not_be_moved(self):
        real = Path.rename

        def rename(path, target):
            if path == self.applications / "Howlbox.app":
                raise PermissionError("kept by macOS")
            return real(path, target)
        with patch.object(Path, "rename", rename):
            self.unchanged()
        # It was open and had to end for this, so it is opened again.
        self.assertEqual((self.quit, self.opened), ([self.old], [self.old]))

    def test_the_new_one_may_not_take_its_place(self):
        real = Path.rename

        def rename(path, target):
            if path.parent.name.startswith(".Howlbox-") and Path(target).name == "Howlbox.app":
                raise PermissionError("kept by macOS")
            return real(path, target)
        with patch.object(Path, "rename", rename):
            self.unchanged()

    def test_a_trash_that_takes_nothing_costs_nobody_the_new_app(self):
        def refuse(app):
            raise OSError("no trash here")
        with patch.object(place, "discard", refuse), self.assertLogs(level="WARNING"):
            self.assertEqual(self.put(), self.applications / "Howlbox.app")
        self.assertEqual(words(self.applications / "Howlbox.app"), "new")
        self.assertEqual(len(self.names()), 2)


class Marked(Case):
    """The mark of a download. Whoever sees the installer has allowed the app, and is not asked again about the same one."""

    def test_the_copy_is_freed_of_it_before_it_takes_its_place(self):
        there = []
        with patch.object(place, "free", lambda app: there.append((app.parent.name.startswith(place.WORK), self.names()))):
            self.put()
        self.assertEqual([aside for aside, _ in there], [True])
        self.assertNotIn("Howlbox.app", there[0][1])

    def test_another_app_than_the_one_that_was_allowed_is_neither_freed_nor_installed(self):
        made_up(self.applications, "2.0.0", words="old")
        with patch.object(place, "seal", lambda app: str(app)):
            self.refused(place.KEPT)
        self.assertEqual((self.freed, self.names(), words(self.applications / "Howlbox.app")), ([], ["Howlbox.app"], "old"))

    def test_an_app_without_a_whole_seal_is_not_freed(self):
        with patch.object(place, "sealed", lambda app: False):
            self.refused(place.KEPT)
        self.assertEqual(self.freed, [])


class Program:
    """A program as macOS tells of it. It ends `after` looks at whether it is still there, or never."""

    def __init__(self, number, app, after=0):
        self.number, self.app, self.after, self.asked = number, app, after, 0

    def processIdentifier(self):
        return -1 if self.asked and not self.after else self.number

    def terminate(self):
        self.asked += 1

    def bundleURL(self):
        return SimpleNamespace(path=lambda: str(self.app))

    def alive(self):
        self.after = self.after and self.after - 1
        return self.after is None or self.after > 0


class Ending(unittest.TestCase):
    """Asking the Howlbox that is open to quit. No program is really started or ended."""

    def running(self, *programs, own=1):
        kit = SimpleNamespace(NSRunningApplication=SimpleNamespace(runningApplicationsWithBundleIdentifier_=lambda name: list(programs)))
        with patch.dict(sys.modules, AppKit=kit), patch.object(place.os, "getpid", lambda: own):
            return place.running(Path("/made-up/Applications/Howlbox.app"))

    def test_only_what_runs_from_there_is_meant_and_never_the_installer(self):
        there = "/made-up/Applications/Howlbox.app"
        ours, installer, other = Program(7, there), Program(1, there), Program(8, "/Volumes/Howlbox/Howlbox.app")
        self.assertEqual(self.running(ours, installer, other), [ours])

    def test_one_that_macos_runs_from_a_passing_place_is_known_by_its_first(self):
        aside = Program(7, "/private/var/AppTranslocation/11/d/Howlbox.app")
        with patch.object(place, "first_place", lambda path: Path("/made-up/Applications/Howlbox.app")):
            self.assertEqual(self.running(aside), [aside])

    def ended(self, *programs):
        by_number = {one.number: one for one in programs}
        # Asked for number -1 the system answers for all programs at once, as if this one were still there.
        with patch.object(place, "_alive", lambda number: number not in by_number or by_number[number].alive()), \
                patch.object(place, "PATIENCE", .05), patch.object(place, "AGAIN", .001):
            return place.ended(list(programs))

    def test_it_is_asked_once_and_waited_for(self):
        one = Program(7, "", after=3)
        self.assertTrue(self.ended(one))
        self.assertEqual(one.asked, 1)

    def test_one_that_has_ended_at_once_counts_as_ended(self):
        self.assertTrue(self.ended(Program(7, "")))

    def test_one_that_stays_is_not_waited_for_for_ever(self):
        self.assertFalse(self.ended(Program(7, "", after=None)))


@unittest.skipUnless(sys.platform == "darwin", "only a Mac has these tools")
class Sealed(unittest.TestCase):
    """The system's own tools for copying, for the seal and for the mark of a download."""

    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.app = made_up(self.root)
        subprocess.run(["/usr/bin/codesign", "--sign", "-", str(self.app)], check=True, capture_output=True)

    def test_a_copy_keeps_its_seal_and_one_that_was_touched_has_lost_it(self):
        new = self.root / "copy.app"
        place.copy(self.app, new)
        self.assertTrue(place.sealed(new))
        (new / "Contents" / "Info.plist").write_bytes((new / "Contents" / "Info.plist").read_bytes() + b"\n")
        self.assertFalse(place.sealed(new))

    def test_a_copy_has_the_seal_of_its_app_and_another_app_has_not(self):
        new, other = self.root / "copy.app", made_up(self.root / "elsewhere", "2.2.0")
        place.copy(self.app, new)
        subprocess.run(["/usr/bin/codesign", "--sign", "-", str(other)], check=True, capture_output=True)
        self.assertRegex(place.seal(self.app), r"^[0-9a-f]{40}$")
        self.assertEqual(place.seal(new), place.seal(self.app))
        self.assertNotEqual(place.seal(other), place.seal(self.app))
        self.assertIsNone(place.seal(made_up(self.root / "without")))

    def marked(self, path):
        return subprocess.run(["/usr/bin/xattr", "-p", "com.apple.quarantine", str(path)], capture_output=True).returncode == 0

    def test_the_installed_app_is_free_of_the_mark_throughout_and_the_one_it_came_from_keeps_it(self):
        inside = Path("Contents/MacOS/Howlbox")
        for path in (self.app, self.app / inside):
            subprocess.run(["/usr/bin/xattr", "-w", "com.apple.quarantine", "0083;00000000;Made-up;11111111-2222-3333-4444-555555555555", str(path)], check=True)
        (self.root / "Applications").mkdir()
        new = place.put(self.app, self.root / "Applications")
        self.assertEqual([self.marked(path) for path in (new, new / inside, self.app, self.app / inside)], [False, False, True, True])
        self.assertTrue(place.sealed(new))

    def test_a_mark_that_does_not_come_off_does_not_stop_the_install(self):
        real = place._tool

        def tool(*command, **more):
            return 1 if command[0].endswith("xattr") else real(*command, **more)
        (self.root / "Applications").mkdir()
        with patch.object(place, "_tool", tool), self.assertLogs(level="WARNING"):
            self.assertTrue(place.put(self.app, self.root / "Applications").is_dir())


@unittest.skipUnless(sys.platform == "darwin", "only a Mac has these tools")
class Stuck(unittest.TestCase):
    """A tool of the system that does not end, as on a disk that no longer answers. The installer's window waits for it."""

    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        for name in ("image", "Applications"):
            (self.root / name).mkdir()
        self.app = made_up(self.root / "image")
        subprocess.run(["/usr/bin/codesign", "--sign", "-", str(self.app)], check=True, capture_output=True)
        self.old = made_up(self.root / "Applications", "2.0.0", words="old")
        self.enterContext(patch.object(place, "LIMIT", 1))
        self.enterContext(patch.object(place, "running", lambda app: self.fail("nothing is asked to quit before the copy is good")))

    def put_with_stuck(self, name):
        """Install while the tool of that name only sleeps, and answer how it was refused and how long that took."""
        real, self.started = subprocess.Popen, []

        def start(command, *more, **options):
            stuck = Path(command[0]).name == name
            tool = real(["/bin/sleep", "5"] if stuck else command, *more, **options)
            if stuck:
                self.started.append(tool)
            return tool
        since = time.monotonic()
        with patch.object(subprocess, "Popen", start), self.assertLogs(level="WARNING"), self.assertRaises(place.Refused) as told:
            place.put(self.app, self.root / "Applications")
        return told.exception.why, time.monotonic() - since

    def test_no_tool_is_waited_for_for_ever(self):
        for name in ("ditto", "codesign", "xattr"):
            with self.subTest(tool=name):
                why, took = self.put_with_stuck(name)
                self.assertEqual(why, "stuck")
                self.assertLess(took, 4)
                self.assertEqual([tool.poll() is not None for tool in self.started], [True], "it was stopped")
                self.assertEqual([path.name for path in (self.root / "Applications").iterdir()], ["Howlbox.app"])
                self.assertEqual(words(self.old), "old")

    def test_one_that_cannot_even_be_stopped_is_left_behind(self):
        class Never:
            def __init__(self, *command, **options):
                self.killed = False

            def wait(self, timeout=None):
                if timeout is None:
                    raise AssertionError("waited for without a limit")
                raise subprocess.TimeoutExpired("ditto", timeout)

            def kill(self):
                self.killed = True
        with patch.object(subprocess, "Popen", Never), self.assertRaises(subprocess.TimeoutExpired):
            place.copy(self.app, self.root / "copy.app")


if __name__ == "__main__":
    unittest.main()
