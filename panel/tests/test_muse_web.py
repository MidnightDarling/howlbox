"""The window to sign in to Muse and the hidden view that asks, with stand-ins for the web engine and for its thread. Nothing goes online."""
from pathlib import Path
import sys
import threading
import types
import unittest
from unittest.mock import MagicMock, Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import panel_muse_web as web

TOLD = {"id": "a1", "used": 4}
OUT = {"signedOut": True}
AUTH = ("https", "auth.muse.ai")


class Loop:
    """The thread that draws the windows, and its clock: what is handed to it is done when the test says so."""

    def __init__(self):
        self.now, self.waiting = 0, []

    def later(self, seconds, act):
        self.waiting.append((self.now + seconds, act))

    def run(self, seconds=0):
        end = self.now + seconds
        while due := [entry for entry in self.waiting if entry[0] <= end + 1e-9]:
            entry = min(due, key=lambda entry: entry[0])
            self.waiting.remove(entry)
            self.now = max(self.now, entry[0])
            entry[1]()
        self.now = end


class View:
    """A web view that shows what the test says."""

    def __init__(self, at):
        self.at, self.loading = at, False
        self.asked = []

    def isLoading(self):
        return self.loading

    def URL(self):
        return self.at


class Case(unittest.TestCase):
    def setUp(self):
        self.loop, self.log = Loop(), []
        self.views = []
        self.at = web.SITE
        for name, value in {"on_main": lambda act: self.loop.later(0, act), "later": self.loop.later, "view_of": self.view_of,
                            "load": lambda view, address: self.log.append(("load", address)), "place": lambda view: view.at,
                            "empty": lambda view: self.log.append(("empty", self.views.index(view))),
                            "erase": lambda store: self.log.append(("erase", store)),
                            "put": lambda view, known, told: self.log.append(("put", known)) or view.asked.append(told)}.items():
            self.enterContext(patch.object(web, name, value))
        self.enterContext(patch.object(web.time, "monotonic", lambda: self.loop.now))

    def view_of(self, store, frame=None):
        self.views.append(View(self.at))
        return self.views[-1]

    def did(self, what):
        return [entry[1] for entry in self.log if entry[0] == what]


class Asking(Case):
    def question(self, known="k"):
        question = web.Question("store", known)
        question.begin()
        return question

    def test_it_is_put_from_the_quiet_page_once_that_is_there(self):
        question = self.question()
        self.views[0].loading = True
        self.loop.run(5)
        self.assertEqual((self.did("load"), self.did("put")), ([web.QUIET], []))
        self.views[0].loading = False
        self.loop.run(1)
        self.assertEqual(self.did("put"), ["k"])
        self.views[0].asked[0](TOLD)
        self.assertEqual((question.wait(), self.did("empty")), (TOLD, [0]))

    def test_on_any_other_site_nothing_is_run(self):
        for self.at in (AUTH, ("http", "muse.ai"), ("https", "muse.ai.example"), ("https", "evilmuse.ai"), (None, None)):
            question = self.question()
            self.loop.run(1)
            self.assertEqual(question.wait(), {"failed": "led elsewhere"})
        self.assertEqual(self.did("put"), [])
        self.assertEqual(self.did("empty"), [0, 1, 2, 3, 4])

    def test_cut_off_at_any_point_it_goes_no_further_and_takes_no_answer(self):
        for loading in (True, False):
            self.log.clear()
            question = self.question()
            view = self.views[-1]
            view.loading = loading
            self.loop.run(1)
            question.end(None)
            view.loading = False
            self.loop.run(60)
            for told in view.asked:
                told(TOLD)
            self.assertIsNone(question.wait())
            self.assertEqual((len(self.did("put")), len(self.did("empty"))), (0 if loading else 1, 1))

    def test_cut_off_before_it_began_it_opens_nothing(self):
        question = web.Question("store", None)
        question.end(None)
        question.begin()
        self.assertEqual(self.views, [])

    def test_one_that_takes_too_long_is_given_up_and_its_view_emptied(self):
        question = self.question()
        with patch.object(web, "PATIENCE", .01):
            self.assertIsNone(question.wait())
        self.loop.run()
        self.assertEqual(self.did("empty"), [0])

    def test_a_web_engine_that_fails_is_no_answer(self):
        with patch.object(web, "view_of", side_effect=RuntimeError("private")), self.assertLogs(level="WARNING") as logs:
            self.assertIsNone(self.question().wait())
        self.assertNotIn("private", "".join(logs.output))


class Windowed(Case):
    """With a stand-in for the window as well."""

    def setUp(self):
        super().setUp()
        self.at = AUTH
        self.windows = []
        self.keeper = types.SimpleNamespace()
        maker = Mock()
        maker.alloc.return_value.init.return_value = self.keeper
        self.enterContext(patch.object(web, "_keeper", return_value=maker))

        def show(sign_in, view):
            self.windows.append(Mock(name="window"))
            sign_in._windows.append((self.windows[-1], view))
        self.enterContext(patch.object(web.SignIn, "_show", show))
        self.over = Mock()
        self.site = web.Site("store")
        self.site.keep()

    def open(self):
        self.site.sign_in("Sign in", self.over)
        self.loop.run()

    def arrive_in(self, at):
        """The user signs in, in the window with this number."""
        self.views[at].at = web.SITE
        self.keeper.arrived(self.views[at])
        self.loop.run(1)
        self.views[at].asked[-1](TOLD)

    def arrive(self, at=web.SITE):
        self.views[0].at = at
        self.keeper.arrived(self.views[0])
        self.loop.run(1)


class SigningIn(Windowed):
    def test_whoever_signed_in_is_recognised_when_the_page_comes_back_to_muse(self):
        self.open()
        self.loop.run(600)
        self.assertEqual(self.did("put"), [], "on the pages where one signs in nothing of ours runs")
        self.arrive()
        self.views[0].asked[0](TOLD)
        self.over.assert_called_once_with(TOLD)
        self.assertEqual(self.did("empty"), [0])
        self.windows[0].close.assert_called_once_with()

    def test_an_open_window_asks_less_and_less_often(self):
        self.open()
        self.arrive()
        for _ in range(3600):
            for told in self.views[0].asked[:]:
                self.views[0].asked.remove(told)
                told(OUT)
            self.loop.run(1)
        self.assertLess(len(self.did("put")), 22, "in an hour")
        self.over.assert_not_called()

    def test_after_a_question_that_failed_only_a_new_page_brings_another(self):
        self.open()
        self.arrive()
        self.views[0].asked[0]({"failed": "no action"})
        self.loop.run(3600)
        self.assertEqual(len(self.did("put")), 1)
        self.arrive()
        self.assertEqual(len(self.did("put")), 2)

    def test_the_title_bar_says_whose_page_it_is(self):
        self.open()
        self.loop.run(1)
        self.windows[0].setSubtitle_.assert_called_with("auth.muse.ai")
        self.views[0].at = ("http", "auth.muse.ai")
        self.loop.run(1)
        self.windows[0].setSubtitle_.assert_called_with("")

    def test_the_user_can_shut_it_and_open_it_again(self):
        self.assertFalse(self.site.signing())
        self.open()
        with patch.dict(sys.modules, AppKit=MagicMock()):
            self.open()
        self.assertEqual(len(self.windows), 1, "one at a time")
        self.windows[0].makeKeyAndOrderFront_.assert_called_once_with(None)
        self.assertTrue(self.site.signing())
        self.keeper.done(self.windows[0])
        self.over.assert_called_once_with(None)
        self.assertFalse(self.site.signing())
        self.open()
        self.assertEqual(len(self.windows), 2)

    def test_a_link_is_for_the_browser_and_a_page_of_the_sign_in_gets_a_window_of_its_own(self):
        self.open()
        kit, app = MagicMock(WKNavigationTypeLinkActivated=0), MagicMock()
        address = Mock(scheme=lambda: "https")
        with patch.dict(sys.modules, WebKit=kit, AppKit=app):
            self.assertIsNone(self.keeper.asked("setup", Mock(navigationType=lambda: 0, request=lambda: Mock(URL=lambda: address))))
            app.NSWorkspace.sharedWorkspace().openURL_.assert_called_once_with(address)
            made = self.keeper.asked("setup", Mock(navigationType=lambda: -1))
        self.assertIs(made, kit.WKWebView.alloc().initWithFrame_configuration_.return_value)
        self.assertEqual(len(self.windows), 2)
        self.views.append(made)
        self.keeper.done(self.windows[1])
        self.over.assert_not_called()
        self.assertEqual(self.did("empty"), [1])

    def test_one_that_cannot_be_opened_can_be_tried_again(self):
        with patch.object(web, "view_of", side_effect=RuntimeError), self.assertLogs(level="WARNING"):
            self.open()
        self.over.assert_called_once_with(None)
        self.open()
        self.assertEqual(len(self.windows), 1)


class Erasing(Windowed):
    def test_the_window_is_emptied_before_the_sign_in_is_deleted_and_it_is_deleted_once_more_a_little_later(self):
        self.open()
        self.site.erase()
        self.loop.run()
        self.assertEqual([entry[0] for entry in self.log[-2:]], ["empty", "erase"])
        self.over.assert_called_once_with(None)
        self.loop.run(web.SETTLE)
        self.assertEqual(self.did("erase"), ["store", "store"])

    def test_a_question_under_way_is_cut_off_before_the_sign_in_is_deleted(self):
        self.at, said = web.SITE, []
        asking = threading.Thread(target=lambda: said.append(self.site.ask("k")))
        asking.start()
        while not self.loop.waiting:
            pass
        self.loop.run(1)
        self.assertEqual(self.did("put"), ["k"])
        self.site.erase()
        self.loop.run()
        asking.join(5)
        self.assertEqual((said, [entry[0] for entry in self.log[-2:]]), ([None], ["empty", "erase"]))

    def test_leave_given_again_at_once_keeps_the_new_sign_in(self):
        self.open()
        self.site.erase()
        self.site.keep()
        self.open()
        self.arrive_in(1)
        self.loop.run(web.SETTLE + 1)
        self.over.assert_called_with(TOLD)
        self.assertEqual((len(self.windows), self.did("erase")), (2, ["store"]))
        self.open()
        self.site.erase()
        self.loop.run()
        self.assertEqual(self.did("empty"), [0, 1, 2], "the last window is known, and put away")

    def test_a_question_put_when_leave_was_given_again_at_once_is_not_cut_off(self):
        self.at, said = web.SITE, []
        self.site.erase()
        self.site.keep()
        asking = threading.Thread(target=lambda: said.append(self.site.ask("k")))
        asking.start()
        while len(self.loop.waiting) < 2:
            pass
        self.loop.run(1)
        self.views[0].asked[0](TOLD)
        asking.join(5)
        self.assertEqual(said, [TOLD])

    def test_what_was_asked_for_just_before_the_leave_was_gone_is_not_begun(self):
        said = []
        self.site.sign_in("Sign in", self.over)
        asking = threading.Thread(target=lambda: said.append(self.site.ask("k")))
        asking.start()
        while len(self.loop.waiting) < 2:
            pass
        self.site.erase()
        self.loop.run(1)
        asking.join(5)
        self.assertEqual((said, self.views, self.windows), ([None], [], []))


class Engine(unittest.TestCase):
    """What the web engine itself is told."""

    NAME = "0B0D2E1C-54B7-5B0E-9C0B-9C8A1D6E5F27"

    def setUp(self):
        self.kit, self.base = MagicMock(), MagicMock()
        self.base.NSUUID.alloc().initWithUUIDString_.side_effect = lambda name: "id of " + name
        self.enterContext(patch.dict(sys.modules, WebKit=self.kit, Foundation=self.base))
        self.stores = self.kit.WKWebsiteDataStore

    def test_a_view_keeps_what_it_is_given_in_the_store_named_and_in_no_other(self):
        web.view_of(self.NAME)
        self.stores.dataStoreForIdentifier_.assert_called_once_with("id of " + self.NAME)
        setup = self.kit.WKWebViewConfiguration.alloc().init()
        setup.setWebsiteDataStore_.assert_called_once_with(self.stores.dataStoreForIdentifier_.return_value)
        self.stores.defaultDataStore.assert_not_called()

    def test_the_question_runs_in_a_world_of_its_own_and_hands_the_engine_nothing_back(self):
        view, told = Mock(), Mock(return_value="something")
        web.put(view, "a1", told)
        source, given, frame, world, answered = view.callAsyncJavaScript_arguments_inFrame_inContentWorld_completionHandler_.call_args.args
        self.assertEqual((source, given, frame), (web.SCRIPT.read_text("utf8"), {"known": "a1"}, None))
        self.kit.WKContentWorld.worldWithName_.assert_called_once_with("howlbox")
        self.assertIs(world, self.kit.WKContentWorld.worldWithName_.return_value)
        for answer, error, heard in ((TOLD, None, TOLD), (None, None, None), (TOLD, "failed", None)):
            self.assertIsNone(answered(answer, error))
            told.assert_called_with(heard)

    def test_all_that_is_in_the_store_is_deleted_whenever_it_was_put_there(self):
        for names, times in (([], 0), (["1" + self.NAME[1:]], 0), ([self.NAME.lower()], 1)):
            self.kit.reset_mock()
            web.erase(self.NAME)
            calls = [name for name, _, _ in self.kit.mock_calls]
            self.assertLess(calls.index("WKWebViewConfiguration.alloc"), calls.index("WKWebsiteDataStore.fetchAllDataStoreIdentifiers_"),
                            "asked for its stores before it has set itself up, the web engine ends the program")
            self.stores.fetchAllDataStoreIdentifiers_.call_args.args[0]([Mock(UUIDString=lambda name=name: name) for name in names])
            self.assertEqual(self.stores.dataStoreForIdentifier_.call_count, times, "none is made to find out")
        remove = self.stores.dataStoreForIdentifier_.return_value.removeDataOfTypes_modifiedSince_completionHandler_
        self.assertIs(remove.call_args.args[0], self.stores.allWebsiteDataTypes.return_value)
        self.base.NSDate.dateWithTimeIntervalSince1970_.assert_called_with(0)

    def test_a_place_is_the_scheme_and_the_whole_host(self):
        for scheme, host in (("https", "muse.ai"), ("http", "muse.ai"), ("https", "muse.ai.example")):
            address = Mock(scheme=lambda scheme=scheme: scheme, host=lambda host=host: host)
            self.assertEqual(web.place(Mock(URL=lambda address=address: address)) == web.SITE, (scheme, host) == ("https", "muse.ai"))
        self.assertNotEqual(web.place(Mock(URL=lambda: None)), web.SITE)

    def test_emptying_a_view_ends_its_page(self):
        view = Mock()
        web.empty(view)
        view.stopLoading.assert_called_once_with()
        view.loadHTMLString_baseURL_.assert_called_once_with("", None)
        view.setUIDelegate_.assert_called_once_with(None)


if __name__ == "__main__":
    unittest.main()
