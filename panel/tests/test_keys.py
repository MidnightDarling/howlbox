"""What Tab reaches in the windows on macOS: the parts that can be checked without a window."""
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


class TabTest(unittest.TestCase):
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


if __name__ == "__main__":
    unittest.main()
