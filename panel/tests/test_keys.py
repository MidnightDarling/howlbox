"""Keys in the windows on macOS, what Tab reaches and when the panel takes them: the parts that can be checked without a window."""
from importlib.util import find_spec
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import panel_guest
import panel_windows


class Preferences:
    """The web engine's settings as macOS 12.3 and later have them."""

    def __init__(self):
        self.reached = False

    def respondsToSelector_(self, name):
        return name == "setTabFocusesLinks:"

    def setTabFocusesLinks_(self, on):
        self.reached = on


class OlderPreferences:
    """The same before macOS 12.3: what is not there can be asked for, and not be set."""

    def respondsToSelector_(self, name):
        return False


class Told(list):
    """An event of the window library: what is added to it is called each time it happens."""

    def __iadd__(self, act):
        self.append(act)
        return self

    def happen(self):
        for act in self:
            act()


def window_with(preferences):
    """A window as the window library hands it out, with a page in it whose web engine has these settings."""
    view = Mock()
    view.configuration.return_value.preferences.return_value = preferences
    return Mock(events=Mock(loaded=Told(), closed=Told()), native=Mock(contentView=Mock(return_value=view)))


class Drawing(unittest.TestCase):
    def setUp(self):
        # What was handed to the thread that draws the windows, and waits there for its turn.
        self.waiting = []
        helper = Mock(callAfter=lambda act, *given: self.waiting.append(lambda: act(*given)))
        fakes = patch.dict(sys.modules, {"PyObjCTools": Mock(AppHelper=helper), "PyObjCTools.AppHelper": helper})
        fakes.start()
        self.addCleanup(fakes.stop)

    def drawn(self):
        """The thread that draws the windows gets to what waits for it."""
        waiting, self.waiting = self.waiting, []
        for act in waiting:
            act()


class TabTest(Drawing):
    def made(self, window, platform="darwin"):
        with patch.dict(sys.modules, webview=Mock(create_window=Mock(return_value=window))):
            return panel_windows.create_window("Howlbox", transparent=True, platform=platform)

    def test_on_a_mac_tab_reaches_the_buttons_of_a_window_once_its_page_is_there(self):
        settings = Preferences()
        window = self.made(window_with(settings))
        self.assertEqual(self.waiting, [], "until its page is there the window has none of the web engine in it")
        window.events.loaded.happen()
        self.assertIs(settings.reached, False, "the web engine is only touched on the thread that draws the windows")
        self.drawn()
        self.assertIs(settings.reached, True)

    def test_a_page_that_is_loaded_again_is_no_different(self):
        settings = Preferences()
        window = self.made(window_with(settings))
        for _ in range(2):
            settings.reached = False
            window.events.loaded.happen()
            self.drawn()
            self.assertIs(settings.reached, True)

    def test_a_window_that_stands_in_for_the_panel_is_treated_the_same(self):
        # The wake screen, the first run and the hall are all opened here.
        settings = Preferences()
        window = window_with(settings)
        with patch.dict(sys.modules, webview=Mock(create_window=Mock(return_value=window))), \
                patch.dict(panel_windows.create_window.__kwdefaults__, platform="darwin"), \
                patch.object(panel_guest.threading, "Timer"):
            panel_guest.open_window(Path(__file__), lambda end: None, (10, 10), None, lambda: None, 60)
        window.events.loaded.happen()
        self.drawn()
        self.assertIs(settings.reached, True)

    def test_a_system_that_does_not_know_the_setting_is_left_as_it_is(self):
        window = self.made(window_with(OlderPreferences()))
        window.events.loaded.happen()
        with self.assertNoLogs(level="WARNING"):
            self.drawn()

    def test_a_window_that_was_closed_meanwhile_is_let_go(self):
        window = self.made(Mock(events=Mock(loaded=Told()), native=Mock(contentView=Mock(return_value=None))))
        window.events.loaded.happen()
        with self.assertNoLogs(level="WARNING"):
            self.drawn()

    def test_what_goes_wrong_is_written_down_and_stops_nothing(self):
        window = self.made(Mock(events=Mock(loaded=Told()), native=Mock(contentView=Mock(return_value=object()))))
        window.events.loaded.happen()
        with self.assertLogs(level="WARNING") as noted:
            self.drawn()
        self.assertIn("AttributeError", noted.output[0])

    def test_elsewhere_than_on_a_mac_nothing_is_asked_for(self):
        for platform in ("win32", "linux"):
            with self.subTest(platform=platform):
                window = self.made(window_with(Preferences()), platform)
                self.assertEqual(window.events.loaded, [])


class Native:
    """The panel's window as the system has it. It may take the keyboard only while `focus` says so, as in the window library."""

    def __init__(self):
        self.focus, self.key, self.visible, self.taken = False, False, True, 0

    def contentView(self):
        return None

    def isVisible(self):
        return self.visible

    def isKeyWindow(self):
        return self.key

    def makeKeyWindow(self):
        self.key, self.taken = self.key or self.focus, self.taken + 1


class ListenTest(Drawing):
    """The panel takes the keyboard once it was pressed, and at no other time."""

    def setUp(self):
        super().setUp()
        self.watching = []
        self.appkit = Mock(NSEventMaskLeftMouseUp=4, NSEventMaskKeyDown=1024, NSEventModifierFlagCommand=1 << 20)
        self.appkit.NSEvent.addLocalMonitorForEventsMatchingMask_handler_ = lambda mask, act: self.watching.append((mask, act)) or act
        fakes = patch.dict(sys.modules, AppKit=self.appkit)
        fakes.start()
        self.addCleanup(fakes.stop)

    def panel(self, **options):
        self.native = Native()
        window = Mock(events=Mock(loaded=Told()), native=self.native)
        with patch.dict(sys.modules, webview=Mock(create_window=Mock(return_value=window))):
            panel_windows.create_window("Howlbox", transparent=True, **{"platform": "darwin", "listens": True, **options})
        window.events.loaded.happen()
        self.drawn()
        return window

    def let_go(self, over):
        """The pointer's button comes up over a window. Answers what is left of that for the window itself."""
        event = Mock(window=lambda: over)
        return event, [act(event) for mask, act in self.watching if mask == self.appkit.NSEventMaskLeftMouseUp]

    def passes(self, char, held, alone=None):
        """Whether a key, pressed while the keys in `held` are down, goes on to the window. `alone` is what it writes without them."""
        event = Mock(modifierFlags=lambda: held, characters=lambda: char, charactersIgnoringModifiers=lambda: alone or char)
        return all(act(event) is event for mask, act in self.watching if mask == self.appkit.NSEventMaskKeyDown)

    def test_shown_and_not_pressed_it_takes_no_keys(self):
        self.panel()
        self.assertEqual((self.native.key, self.native.focus, self.native.taken), (False, False, 0))

    def test_pressed_it_takes_the_keys_only_after_the_press_was_handed_to_the_page(self):
        self.panel()
        event, passed = self.let_go(self.native)
        self.assertEqual(passed, [event], "the press goes on to the page as it did")
        self.assertFalse(self.native.key, "a window that may take keys before the press has its first press swallowed by the system")
        self.drawn()
        self.assertTrue(self.native.key)

    def test_the_leave_lasts_for_that_moment_so_that_no_later_showing_takes_the_keyboard(self):
        self.panel()
        self.let_go(self.native)
        self.drawn()
        self.assertIs(self.native.focus, False)

    def test_a_press_in_another_window_of_ours_is_not_the_panels(self):
        self.panel()
        self.let_go(Native())
        self.drawn()
        self.assertEqual(self.native.taken, 0)

    def test_a_press_that_belongs_to_no_window_is_passed_on(self):
        self.panel()
        event, passed = self.let_go(None)
        self.drawn()
        self.assertEqual((passed, self.native.taken), ([event], 0))

    def test_a_panel_that_stepped_aside_with_the_press_takes_nothing(self):
        self.panel()
        self.let_go(self.native)
        self.native.visible = False
        self.drawn()
        self.assertEqual(self.native.taken, 0)

    def test_a_panel_that_has_the_keyboard_is_left_alone(self):
        self.panel()
        for _ in range(2):
            self.let_go(self.native)
            self.drawn()
        self.assertEqual(self.native.taken, 1)

    def test_a_page_that_is_loaded_again_does_not_watch_twice(self):
        window = self.panel()
        window.events.loaded.happen()
        self.drawn()
        self.assertEqual(sorted(mask for mask, _ in self.watching), [4, 1024])

    def test_command_w_does_not_end_the_program(self):
        # The window library closes the window that has the keyboard with it, and with the panel the program ends.
        self.panel()
        command = self.appkit.NSEventModifierFlagCommand
        self.appkit.NSApp.keyWindow = lambda: Native()
        self.assertTrue(self.passes("w", command), "while another window of ours has the keyboard, such as the hall, it is that one's")
        self.appkit.NSApp.keyWindow = lambda: None
        self.assertFalse(self.passes("w", command), "a program that is just being left has no such window, and its keys can still reach the panel")
        self.appkit.NSApp.keyWindow = lambda: self.native
        for char, held, goes_on in (("w", command, False), ("W", command | 1 << 16, False), ("w", 0, True), ("q", command, True), ("", command, True)):
            with self.subTest(char=char, held=held):
                self.assertIs(self.passes(char, held), goes_on)
        self.assertFalse(self.passes("w", command, alone="ц"), "a Russian keyboard writes Latin letters while Command is held")

    def test_what_goes_wrong_leaves_the_window_as_it_was(self):
        self.panel()
        self.native.makeKeyWindow = Mock(side_effect=RuntimeError("no"))
        self.let_go(self.native)
        with self.assertLogs(level="WARNING"):
            self.drawn()
        self.assertIs(self.native.focus, False)

    def test_only_the_panel_does_this_and_only_on_a_mac(self):
        for options in ({"listens": False}, {"platform": "win32"}, {"platform": "linux"}):
            with self.subTest(**options):
                self.panel(**options)
                self.assertEqual(self.watching, [])


@unittest.skipUnless(sys.platform == "darwin" and find_spec("WebKit"), "asks the system's own web engine, through PyObjC")
class RealTest(unittest.TestCase):
    def test_the_web_engine_of_this_system_knows_the_setting_by_the_name_used_here(self):
        import WebKit
        import panel_keys

        settings = WebKit.WKPreferences.alloc().init()
        if not settings.respondsToSelector_("setTabFocusesLinks:"):
            self.skipTest("macOS before 12.3")
        self.assertFalse(settings.tabFocusesLinks())
        panel_keys.reach(window_with(settings))
        self.assertTrue(settings.tabFocusesLinks())

    @unittest.skipUnless(find_spec("webview"), "asks the window library")
    def test_the_window_library_lets_a_window_take_the_keyboard_while_its_focus_says_so(self):
        # `panel_keys.take` rests on this. Were it to change, the panel would take no keys, and nothing would say why.
        from webview.platforms.cocoa import BrowserView

        window = BrowserView.WindowHost.alloc().init()
        for on in (False, True, False):
            window.focus = on
            self.assertIs(bool(window.canBecomeKeyWindow()), on)


if __name__ == "__main__":
    unittest.main()
