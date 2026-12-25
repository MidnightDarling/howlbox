"""The week of Muse: what is made of muse.ai's answer, and how the switch, the sign-in and the card go together. Nothing here goes online."""
import json
from pathlib import Path
import sys
import threading
import time
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import service  # first: it puts the modules the panel shares on the path
import panel_muse_account as account
from test_service import Folder, setUpModule  # noqa: F401
from vendor_tool import SignedOut

MUSE = service.IDS.index("muse")
TOLD = {"id": "a1", "state": "METERED", "used": 4.0, "resetsAt": 1_798_000_000}
OUT = {"signedOut": True}


class Answer(unittest.TestCase):
    def test_the_week_becomes_a_window(self):
        self.assertEqual(account.windows(TOLD, 100), (service.usage.Window("seven_day", 4.0, 100, 1_798_000_000, 7 * 86400, None),))

    def test_an_account_without_a_limit_has_no_window(self):
        self.assertEqual(account.windows({"id": "a1", "state": "UNLIMITED", "used": None}, 100), ())

    def test_what_is_no_answer_is_an_error_and_never_no_use_at_all(self):
        for odd in ({"used": None}, {"used": "4"}, {"used": True}, {"used": -1}, {"used": float("nan")}, {"resetsAt": "soon"}, {"resetsAt": 1e15}):
            with self.assertRaises(ValueError, msg=odd):
                account.windows({**TOLD, **odd}, 100)
        with self.assertRaises(SignedOut):
            account.windows(OUT, 100)
        for none in (None, {"failed": "answer 500"}):
            with self.assertRaises(OSError) as caught:
                account.windows(none, 100)
            self.assertNotIsInstance(caught.exception, SignedOut)


class Asking(unittest.TestCase):
    def setUp(self):
        self.site = Mock(spec=["ask", "sign_in", "erase", "keep", "signing"])
        self.account = account.Account(Path("/made/up"), self.site)
        self.enterContext(patch.object(account, "find", lambda: True))

    def test_without_the_leave_nothing_goes_out(self):
        for _ in range(2):
            with self.assertRaises(OSError):
                self.account.ask()
            self.account.sign_in("Sign in", Mock())
            self.account.follow(True)
            self.account.follow(False)
        self.site.ask.assert_not_called()
        self.site.sign_in.assert_not_called()
        self.assertEqual(self.site.erase.call_count, 2)

    def test_the_id_that_worked_is_used_again_until_a_question_fails_or_the_leave_is_gone(self):
        self.account.follow(True)
        self.site.ask.side_effect = [TOLD, None, TOLD, TOLD]
        self.account.ask()
        with self.assertRaises(OSError):
            self.account.ask()
        self.account.ask()
        self.account.follow(False)
        self.account.follow(True)
        self.account.ask()
        self.assertEqual([call.args for call in self.site.ask.call_args_list], [(None,), ("a1",), (None,), (None,)])

    def test_an_answer_that_comes_after_the_leave_is_gone_leaves_nothing_behind(self):
        self.account.follow(True)
        self.site.ask.side_effect = lambda known: self.account.follow(False) or TOLD
        self.account.ask()
        self.assertIsNone(self.account._known)

    def test_when_the_window_is_gone_what_it_learned_is_told_on_another_thread(self):
        self.account.follow(True)
        for answer, used in ((TOLD, [4.0]), (None, None), ({**TOLD, "used": "odd"}, None)):
            came, heard = threading.Event(), []
            self.account.sign_in("Sign in", lambda told: heard.extend((told, threading.current_thread())) or came.set())
            self.site.sign_in.call_args.args[1](answer)
            self.assertTrue(came.wait(5))
            self.assertEqual(None if heard[0] is None else [window.used for window in heard[0]], used)
            self.assertIsNot(heard[1], threading.current_thread())

    def test_a_window_shut_because_the_leave_is_gone_asks_nobody(self):
        self.account.follow(True)
        then = Mock()
        self.account.sign_in("Sign in", then)
        self.account.follow(False)
        self.site.sign_in.call_args.args[1](None)
        time.sleep(.05)
        then.assert_not_called()

    def test_each_data_folder_has_a_sign_in_of_its_own_and_keeps_it(self):
        def store(folder):
            return account.Account(Path(folder))._site._store
        self.assertEqual(store("/one"), store("/one"))
        self.assertNotEqual(store("/one"), store("/two"))


class Offered(unittest.TestCase):
    def test_it_is_offered_only_where_a_store_of_its_own_can_be_had(self):
        for system, version, there in (("win32", "", False), ("darwin", "13.7", False), ("darwin", "", False), ("darwin", "26.5", True)):
            account.find.cache_clear()
            with patch.object(account.sys, "platform", system), patch.object(account.platform, "mac_ver", return_value=(version,)), \
                    patch.dict(sys.modules, WebKit=Mock()):
                self.assertEqual(account.find() is not None, there, (system, version))
        account.find.cache_clear()


class Switch(Folder):
    def panel(self, answers, **prefs):
        self.muse = Mock(spec=["ask", "sign_in", "follow", "signing"], ask=Mock(side_effect=answers), signing=Mock(return_value=False))
        (self.folder / "panel.json").write_text(json.dumps({"visible": ["Muse"], "language": "en", **prefs}), "utf8")
        return service.Service(self.folder, figures={}, roster=list, asking={MUSE: self.muse.ask}, tools={MUSE: lambda: True},
                               accounts={MUSE: self.muse}, portrait=lambda: None)

    def settled(self, panel):
        panel.snapshot()
        end = time.time() + 5
        while panel._asking[MUSE]._asking and time.time() < end:
            time.sleep(.01)
        return panel.snapshot()["usage"].get("muse")

    def test_until_it_is_switched_on_nobody_is_asked_and_no_window_opens(self):
        panel = self.panel([])
        self.assertEqual(self.settled(panel), {"windows": [], "askable": True})
        self.muse.ask.assert_not_called()
        self.muse.sign_in.assert_not_called()

    def test_switching_it_on_opens_the_window_and_the_sign_in_asks_at_once(self):
        panel = self.panel([SignedOut()])
        panel.allow("muse")
        (title, then), _ = self.muse.sign_in.call_args
        self.assertEqual(title, "Sign in to Muse")
        self.assertEqual(self.settled(panel), {"windows": [], "onRequest": True, "signedOut": True})
        # The first question is only a moment old, and no other may follow it yet: the figure is the one the window learned.
        then(account.windows({**TOLD, "resetsAt": time.time() + 86400}, time.time()))
        entry = self.settled(panel)
        self.assertEqual(([window["used"] for window in entry["windows"]], entry.get("signedOut")), ([4.0], None))
        self.assertEqual(self.muse.ask.call_count, 1)

    def test_a_window_that_was_shut_without_a_figure_has_it_asked_for(self):
        panel = self.panel([SignedOut(), account.windows({**TOLD, "resetsAt": time.time() + 86400}, time.time())])
        panel.allow("muse")
        self.settled(panel)
        panel._asking[MUSE]._asked_at -= 60
        self.muse.sign_in.call_args.args[1](None)
        self.assertEqual([window["used"] for window in self.settled(panel)["windows"]], [4.0])

    def test_a_figure_that_comes_after_the_leave_was_taken_back_is_not_taken_in(self):
        panel = self.panel([SignedOut()])
        panel.allow("muse")
        self.settled(panel)
        panel.save({"hidden": {"muse": True}})
        self.muse.sign_in.call_args.args[1](account.windows({**TOLD, "resetsAt": time.time() + 86400}, time.time()))
        self.assertEqual(panel._asking[MUSE]._answer, ())
        self.assertFalse((self.folder / "muse-usage.json").exists())

    def test_while_the_window_is_open_the_card_says_so_and_the_switch_brings_it_to_the_front(self):
        panel = self.panel([()], usage_allowed=["Muse"])
        self.settled(panel)
        store = self.store(panel)
        for opened, said in ((True, {"windows": [], "onRequest": True, "signingIn": True}), (False, {"windows": [], "onRequest": True})):
            panel.scan(store, [lambda since: ()] * len(service.IDS), None, None)
            self.muse.signing.return_value = opened
            self.assertTrue(panel.scan(store, [lambda since: ()] * len(service.IDS), None, None), "the page is told")
            self.assertEqual(panel.snapshot()["usage"]["muse"], said)
            panel.allow("muse")
        self.muse.sign_in.assert_called_once()

    def test_a_sign_in_that_has_run_out_is_renewed_with_the_same_switch(self):
        panel = self.panel([SignedOut()], usage_allowed=["Muse"])
        self.assertTrue(self.settled(panel)["signedOut"])
        self.muse.sign_in.assert_not_called()
        panel.allow("muse")
        self.muse.sign_in.assert_called_once()

    def told(self):
        return [call.args[0] for call in self.muse.follow.call_args_list]

    def test_disconnecting_muse_takes_the_leave_back_and_another_change_does_not(self):
        panel = self.panel([()], usage_allowed=["Muse"])
        panel.save({"volume": 20})
        self.assertEqual(self.told(), [True])
        panel.save({"hidden": {"muse": True}})
        self.assertEqual(self.told(), [True, False])
        self.muse.sign_in.assert_not_called()

    def test_switching_it_off_again_takes_the_leave_back_at_once_and_muse_stays_connected(self):
        panel = self.panel([()], usage_allowed=["Muse"])
        panel.save({"volume": 20})
        self.assertEqual(self.told(), [True])
        self.assertTrue(panel.take_back("muse"))
        self.assertEqual(self.told(), [True, False], "the account hears it with the press: it ends what it is asking and deletes the sign-in")
        self.assertEqual(panel.on_file()["visible"], ["Muse"])
        self.assertEqual(self.settled(panel), {"windows": [], "askable": True})
        self.muse.sign_in.assert_not_called()

    def test_taken_back_while_the_window_to_sign_in_is_open_a_figure_that_window_learns_is_not_taken_in(self):
        panel = self.panel([SignedOut()])
        panel.allow("muse")
        self.settled(panel)
        panel.take_back("muse")
        self.muse.sign_in.call_args.args[1](account.windows({**TOLD, "resetsAt": time.time() + 86400}, time.time()))
        self.assertEqual(panel._asking[MUSE]._answer, ())
        self.assertFalse((self.folder / "muse-usage.json").exists())

    def test_leave_that_another_panel_gives_or_takes_back_is_heard_of_and_opens_no_window_here(self):
        panel = self.panel([(), ()])
        self.settled(panel)
        other = service.Service(self.folder, figures={}, roster=list, asking={MUSE: Mock()}, tools={MUSE: lambda: True}, accounts={})
        other.allow("muse")
        self.settled(panel)
        other.save({"hidden": {"muse": True}})
        panel.snapshot()
        self.assertEqual(self.told(), [False, True, False])
        self.muse.sign_in.assert_not_called()

    def test_a_start_without_the_leave_deletes_what_an_earlier_one_left_behind(self):
        for prefs, told in (({}, [False]), ({"visible": []}, [False]), ({"usage_allowed": ["Muse"]}, [True])):
            panel = self.panel([(), ()], **prefs)
            self.settled(panel)
            self.settled(panel)
            self.assertEqual(self.told(), told, prefs)

    def test_a_look_that_began_before_the_switch_was_pressed_does_not_undo_it(self):
        panel = self.panel([(), ()])
        self.settled(panel)
        before = panel.prefs()
        panel.allow("muse")
        panel._with_leave(before)
        self.assertEqual(self.told(), [False, True])

    def test_settings_that_cannot_be_read_are_no_reason_to_delete_a_sign_in(self):
        panel = self.panel([(), ()], usage_allowed=["Muse"])
        self.settled(panel)
        (self.folder / "panel.json").write_text("{half", "utf8")
        with self.assertLogs(level="WARNING"):
            panel.snapshot()
        self.assertEqual(self.told(), [True])

    def test_every_language_has_a_title_for_the_window(self):
        import languages
        import panel_words
        self.assertEqual(set(panel_words.SIGN_IN), set(languages.LANGUAGES))

    def test_the_account_is_what_is_asked_where_the_real_records_are_read(self):
        self.assertIs(service.ACCOUNTS[MUSE], account.Account)
        self.assertIs(service.TOOLS[MUSE], account.find)
        self.assertNotIn(MUSE, service.ASKING)
        panel = service.Service(self.folder, startup=Mock(), days={}, ledgers={})
        self.assertIn(MUSE, panel._asking)


if __name__ == "__main__":
    unittest.main()
