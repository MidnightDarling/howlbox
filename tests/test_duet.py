"""Replies of Claude Duet, and news of Claude's Projects, from made-up copies of the files its desktop app keeps."""
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import plistlib
import tempfile
import unittest
from unittest.mock import MagicMock, patch

import duet
import feeds
from receipts import Receipts

DUET = feeds.NAMES.index("Claude Duet")
ACCOUNT, TEAM = "aaaaaaaa-0000-4000-8000-000000000001", "bbbbbbbb-0000-4000-8000-000000000002"
DAY = 86400
NOW = 1_800_000_000


def when(at):
    return datetime.fromtimestamp(at, timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def said(name, at, text="Done.", **more):
    """A finished reply as Duet keeps one."""
    return {"uuid": "cmsg_" + name, "sender": "assistant", "created_at": when(at), "updated_at": when(at), "stop_reason": "end_turn",
            "content": [{"type": "text", "text": text, "is_closed": True}], **more}


def asked(name, at, text="And this?"):
    return {**said(name, at, text), "sender": "human", "stop_reason": None}


def channel(name, title="garden", **more):
    return {"id": "chan_" + name, "name": title, "icon": "Aibo2_checklist", "color": "clay", "is_archived": False, "last_message_at": when(NOW), **more}


class Kept(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.object(duet, "LIBRARY", self.root))
        self.enterContext(patch("duet.time.time", return_value=NOW))
        self.turn = 0

    def _new(self, path):
        """Give a file a time of its own, as a later writing would have."""
        self.turn += 1
        os.utime(path, (NOW + self.turn, NOW + self.turn))

    def list(self, channels=(), account=ACCOUNT, **more):
        """What Duet notes in its settings. `more` names other notes, by the last part of their name with underscores."""
        path = self.root / duet.SETTINGS
        path.parent.mkdir(parents=True, exist_ok=True)
        notes = {"Aibo-Channels-Kept": channels if isinstance(channels, dict) else list(channels), **{name.replace("_", "-"): value for name, value in more.items()}}
        path.write_bytes(plistlib.dumps({"standard/Other": True, **{f"com-anthropic-aibo-macOS-account-{account}/org/{TEAM}/{name}": json.dumps(value).encode()
                                                                   for name, value in notes.items()}}))
        self._new(path)

    def talk(self, name, *messages, account=ACCOUNT, **more):
        folder = self.root / duet.TALKS.format(account=account, team=TEAM)
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / f"chan_{name}.json"
        path.write_text(json.dumps({"format_version": 1, "conversation_id": "chan_" + name, "messages": list(messages), **more}), "utf8")
        self._new(path)
        return path

    def scan(self, since=NOW - DAY):
        return list(duet.scan(since))

    def store(self):
        store = feeds.Store(self.root / "inbox.sqlite")
        self.addCleanup(store.c.close)
        return store

    def collect(self, store, clock, start):
        with patch("feeds.time.time", return_value=clock), patch("duet.time.time", return_value=clock):
            return store.collect(DUET, duet.scan, start)


class Replies(Kept):
    def test_a_finished_reply_is_told_under_the_name_of_its_channel(self):
        self.list([channel("one")])
        self.talk("one", asked("q", NOW - 60), said("a", NOW - 50, "**Planted** the beans."))
        self.assertEqual(self.scan(), [feeds.Note(DUET, "d:cmsg_a", "chan_one", "garden", "Planted the beans.", NOW - 50)])

    def test_what_the_user_said_and_a_reply_still_being_written_are_not_told(self):
        self.list([channel("one")])
        half = said("c", NOW - 10)
        half["content"][0]["is_closed"] = False
        self.talk("one", asked("q", NOW - 60), said("b", NOW - 20, stop_reason=None), half, said("d", NOW - 5, "  "), said("e", NOW - 4, stop_reason="tool_use"))
        self.assertEqual(self.scan(), [])

    def test_a_channel_put_away_is_not_read(self):
        self.list([channel("one", is_archived=True)])
        self.talk("one", said("a", NOW - 50))
        self.assertEqual(self.scan(), [])

    def test_a_channel_with_no_words_here_yet_holds_up_nobody(self):
        self.list([channel("one"), channel("two", "kitchen")])
        self.talk("two", said("a", NOW - 50))
        self.assertEqual([note.title for note in self.scan()], ["kitchen"])

    def test_the_main_chat_is_read_under_the_name_the_user_gave_their_duet(self):
        self.list(Aibo_Agents=[{"name": "Pip", "channelId": "chan_home"}])
        self.talk("home", said("a", NOW - 50))
        self.assertEqual([(note.target, note.title) for note in self.scan()], [("chan_home", "Pip")])

    def test_the_name_the_app_has_inside_is_not_shown(self):
        self.list(Aibo_Agents=[{"name": "Aibo", "channelId": "chan_home"}])
        self.talk("home", said("a", NOW - 50))
        self.assertEqual([note.title for note in self.scan()], ["Duet"])

    def test_a_channel_file_that_is_damaged_holds_up_nobody(self):
        self.list([channel("one"), channel("two", "kitchen")])
        self.talk("one").write_text("{", "utf8")
        self.talk("two", said("a", NOW - 50))
        with self.assertLogs(level="WARNING") as told:
            self.assertEqual([note.title for note in self.scan()], ["kitchen"])
            self.scan()
        self.assertEqual(len(told.output), 1)
        self.assertNotIn("garden", told.output[0])

    def test_a_format_that_is_not_known_any_more_is_said_and_not_passed_over(self):
        self.list([channel("one")])
        self.talk("one", {"uuid": "cmsg_a", "sender": "assistant", "words": "Done."})
        with self.assertLogs(level="WARNING"), self.assertRaises(ValueError):
            self.scan()

    def test_settings_that_hold_something_else_are_an_error(self):
        self.list({"not": "a list"})
        with self.assertLogs(level="WARNING"), self.assertRaises(ValueError):
            self.scan()

    def test_damaged_entries_are_left_out(self):
        self.list([None, {"id": "../../etc"}, {"id": "chan_x"}, channel("one")])
        self.talk("one", None, {"uuid": 4}, said("../a", NOW - 9), said("b", NOW - 8, created_at="soon"), said("a", NOW - 50))
        self.assertEqual([note.key for note in self.scan()], ["d:cmsg_a"])

    def test_without_duet_the_look_fails_as_for_any_app_that_is_not_there(self):
        with self.assertRaises(FileNotFoundError):
            self.scan()

    def test_on_a_system_where_its_place_is_not_known_nothing_is_read(self):
        with patch.object(duet, "LIBRARY", None), self.assertRaises(FileNotFoundError):
            self.scan()

    def test_a_channel_of_another_account_is_read_from_the_folder_of_that_account(self):
        other = "cccccccc-0000-4000-8000-000000000003"
        self.list([channel("one")], account=other)
        self.talk("one", said("wrong", NOW - 50))
        self.talk("one", said("right", NOW - 50), account=other)
        self.assertEqual([note.key for note in self.scan()], ["d:cmsg_right"])

    def test_a_file_is_read_again_only_when_it_has_changed(self):
        self.list([channel("one")])
        self.talk("one", said("a", NOW - 50))
        self.scan()
        with patch("duet.json.loads", side_effect=AssertionError("read again")):
            self.scan()
        self.talk("one", said("a", NOW - 50), said("b", NOW - 40))
        self.assertEqual([note.key for note in self.scan()], ["d:cmsg_a", "d:cmsg_b"])


class Arriving(Kept):
    def test_the_first_look_brings_the_newest_three_as_read_and_what_comes_later_as_new(self):
        store = self.store()
        self.list([channel("one")])
        old = [said(str(at), NOW - 500 + at) for at in range(5)]
        self.talk("one", *old)
        self.collect(store, NOW, NOW - 100)
        self.assertEqual([(note.key, note.unread) for note in store.items(DUET)], [("d:cmsg_4", 0), ("d:cmsg_3", 0), ("d:cmsg_2", 0)])
        self.talk("one", *old, said("new", NOW + 5))
        self.collect(store, NOW + 10, NOW - 100)
        self.assertEqual([(note.key, note.unread) for note in store.items(DUET)][0], ("d:cmsg_new", 1))
        self.assertEqual(len(store.items(DUET)), 4)

    def test_what_was_said_while_duet_was_closed_comes_in_when_it_reaches_this_computer(self):
        store = self.store()
        self.list([channel("one")])
        self.talk("one", said("a", NOW - 500))
        self.collect(store, NOW, NOW - 100)
        self.collect(store, NOW + 2 * DAY, NOW - 100)
        self.talk("one", said("a", NOW - 500), said("late", NOW + DAY))
        self.collect(store, NOW + 2 * DAY + 5, NOW - 100)
        self.assertEqual([(note.key, note.unread) for note in store.items(DUET)][0], ("d:cmsg_late", 1))

    def test_a_read_reply_the_history_has_dropped_does_not_come_back(self):
        store = self.store()
        self.list([channel("one")])
        self.talk("one", *[said(str(at), NOW + at) for at in range(150)])
        self.collect(store, NOW + 200, NOW - 100)
        store.read(DUET)
        store.hold = 30 * DAY
        later = NOW + 40 * DAY
        self.talk("one", *[said(str(at), NOW + at) for at in range(150)], said("new", later))
        self.collect(store, later + 1, NOW - 100)
        self.collect(store, later + 60, NOW - 100)
        self.assertEqual(sum(note.unread for note in store.items(DUET)), 1)


    def test_read_news_the_history_has_dropped_does_not_come_back(self):
        store = self.store()
        project = {"id": "chan_plan", "name": "Atlas", "last_message_at": when(NOW + 5), "has_news": True}
        self.list([channel("one")], Aibo_Projects_Kept=[project])
        self.collect(store, NOW + 10, NOW)
        store.read(DUET)
        store.hold = 30 * DAY
        later = NOW + 40 * DAY
        self.talk("one", *[said(str(at), later + at) for at in range(120)])
        self.collect(store, later + 200, NOW)
        self.collect(store, later + 260, NOW)
        self.assertEqual([note.key for note in store.items(DUET) if note.key.startswith(duet.NEWS)], [])


class Projects(Kept):
    def project(self, at=NOW - 30, **more):
        return {"id": "chan_plan", "name": "Atlas", "icon": "Palette", "color": "orange", "last_message_at": when(at), "has_news": True, **more}

    def test_a_project_with_news_is_told_without_its_words(self):
        self.list(Aibo_Projects_Kept=[self.project()])
        self.talk("plan", said("old", NOW - 40, "Words from the last time it was opened."))
        [note] = self.scan()
        self.assertEqual((note.target, note.title, note.body, note.at), ("chan_plan", "Atlas", "", NOW - 30))
        self.assertTrue(note.key.startswith(duet.NEWS))

    def test_a_project_without_news_is_not_told(self):
        for news in ({"has_news": False}, {"has_news": None}):
            self.list(Aibo_Projects_Kept=[self.project(**news)])
            self.assertEqual(self.scan(), [])

    def test_later_news_of_a_project_is_news_again(self):
        self.list(Aibo_Projects_Kept=[self.project()])
        [first] = self.scan()
        self.list(Aibo_Projects_Kept=[self.project(NOW - 10)])
        [second] = self.scan()
        self.assertNotEqual(first.key, second.key)


    def test_a_channel_that_cannot_be_read_leaves_the_news(self):
        self.list([channel("one")], Aibo_Projects_Kept=[self.project()])
        self.talk("one").write_text("{", "utf8")
        with self.assertLogs(level="WARNING"):
            self.assertEqual([note.title for note in self.scan()], ["Atlas"])

    def test_the_words_of_a_project_are_not_read_where_it_is_among_the_channels_too(self):
        self.list([channel("plan", "Atlas")], Aibo_Projects_Kept=[self.project(has_news=False)])
        self.talk("plan", said("a", NOW - 40, "Words."))
        self.assertEqual(self.scan(), [])


class TwoAccounts(Kept):
    """Two accounts of one team keep the same channels and Projects, and what one left behind must not stand over the other."""
    OTHER = {"first": "00000000-0000-4000-8000-000000000009", "last": "ffffffff-0000-4000-8000-000000000009"}

    def both(self, left_behind, mine, left):
        """The settings with the notes of both accounts, that of the one left behind named so that it comes first or last."""
        self.list(**mine)
        path = self.root / duet.SETTINGS
        notes = plistlib.loads(path.read_bytes())
        self.list(account=left_behind, **left)
        path.write_bytes(plistlib.dumps({**notes, **plistlib.loads(path.read_bytes())}))
        self._new(path)

    def test_the_news_of_a_project_is_that_of_the_later_word_on_it(self):
        def project(at, **more):
            return {"channels": [channel("one")], "Aibo_Projects_Kept": [{"id": "chan_plan", "name": "Atlas", "last_message_at": when(at), **more}]}
        for name, account in self.OTHER.items():
            with self.subTest(left_behind=name):
                self.both(account, project(NOW - 30, has_news=True), project(NOW - 300))
                [news] = [note for note in self.scan() if note.key.startswith(duet.NEWS)]
                self.assertEqual(news.at, NOW - 30)
                self.assertEqual(list(duet.viewed({"chan_plan": [(news.key, news.at)]})), [])
                self.both(account, project(NOW - 30), project(NOW - 300, has_news=True))
                self.assertEqual([note for note in self.scan() if note.key.startswith(duet.NEWS)], [])
                self.assertEqual(list(duet.viewed({"chan_plan": [(news.key, news.at)]})), [news.key])

    def test_a_channel_seen_in_one_account_is_read_whatever_the_other_left(self):
        for name, account in self.OTHER.items():
            with self.subTest(left_behind=name):
                self.talk("one", said("a", NOW - 90), said("b", NOW - 20))
                self.talk("one", said("a", NOW - 90), account=account)
                self.both(account, {"channels": [channel("one")], "Aibo_Channel_Chats_Seen": [{"channel": "chan_one", "message": "cmsg_b"}]},
                          {"channels": [channel("one")], "Aibo_Channel_Chats_Seen": [{"channel": "chan_one", "message": "cmsg_a"}]})
                self.assertEqual(set(duet.viewed({"chan_one": [("d:cmsg_a", NOW - 90), ("d:cmsg_b", NOW - 20)]})), {"d:cmsg_a", "d:cmsg_b"})

    def test_a_channel_looks_as_the_later_word_on_it_says(self):
        for name, account in self.OTHER.items():
            with self.subTest(left_behind=name):
                self.both(account, {"channels": [channel("one", color="rose")]}, {"channels": [channel("one", color="ochre", last_message_at=when(NOW - 900))]})
                self.assertEqual(duet.looks()["chan_one"]["color"], "rose")


class Unclear(Kept):
    """A note in Duet's settings that is not what it was takes with it only what it is for."""

    def setUp(self):
        super().setUp()
        duet._told.clear()
        self.talk("one", said("a", NOW - 50))

    def test_folders_marks_and_names_that_cannot_be_made_out_leave_the_replies(self):
        for name in ("Aibo_Channel_Groups_Kept", "Aibo_Channel_Chats_Seen", "Aibo_Agents", "Aibo_Projects_Kept"):
            with self.subTest(note=name), self.assertLogs(level="WARNING") as told:
                duet._told.clear()
                self.list([channel("one")], **{name: {"v": 2}})
                self.assertEqual([note.key for note in self.scan()], ["d:cmsg_a"])
                self.assertEqual(list(duet.viewed({"chan_one": [("d:cmsg_a", NOW - 50)]})), [])
                self.assertEqual(duet.looks()["chan_one"], {"icon": "checklist", "color": "clay"})
                self.assertEqual(len(told.output), 1)

    def test_the_channels_of_one_account_that_cannot_be_made_out_leave_those_of_another(self):
        path = self.root / duet.SETTINGS
        self.list([channel("one")])
        mine = plistlib.loads(path.read_bytes())
        other = "cccccccc-0000-4000-8000-000000000003"
        path.write_bytes(plistlib.dumps({**mine, f"com-anthropic-aibo-macOS-account-{other}/org/{TEAM}/Aibo-Channels-Kept": b"{}"}))
        self._new(path)
        with self.assertLogs(level="WARNING"):
            self.assertEqual([note.key for note in self.scan()], ["d:cmsg_a"])

    def test_a_list_in_which_no_channel_can_be_made_out_is_an_error(self):
        self.list([{**channel("one"), "id": "room-1"}])
        with self.assertLogs(level="WARNING"), self.assertRaises(ValueError):
            self.scan()

    def test_replies_that_cannot_be_made_out_beside_words_of_the_user_are_an_error(self):
        self.list([channel("one")])
        self.talk("one", asked("q", NOW - 60), {"uuid": "cmsg_a", "sender": "assistant", "words": "Done."})
        with self.assertLogs(level="WARNING"), self.assertRaises(ValueError):
            self.scan()


class Looks(Kept):
    def test_a_channel_has_its_icon_its_color_and_the_folder_it_is_in(self):
        self.list([channel("one"), channel("two", icon=None, color=None)], Aibo_Channel_Groups_Kept=[{"id": "g", "name": "Outside", "channels": ["chan_one"]}],
                  Aibo_Projects_Kept=[{"id": "chan_plan", "name": "Atlas", "icon": "Palette", "color": "orange"}], Aibo_Agents=[{"name": "Pip", "channelId": "chan_home"}])
        self.assertEqual(duet.looks(), {
            "chan_one": {"icon": "checklist", "color": "clay", "folder": "Outside"},
            "chan_two": {},
            "chan_plan": {"icon": "palette", "color": "orange", "project": True},
            "chan_home": {},
        })


class Seen(Kept):
    def groups(self, store):
        found = {}
        for note in store.items(DUET):
            found.setdefault(note.target, []).append((note.key, note.at))
        return found

    def filled(self):
        store = self.store()
        self.talk("one", said("a", NOW + 1), asked("q", NOW + 2), said("b", NOW + 3), said("c", NOW + 4))
        self.list([channel("one")])
        self.collect(store, NOW + 10, NOW)
        return store

    def test_replies_up_to_the_last_one_duet_notes_as_seen_are_read(self):
        store = self.filled()
        self.list([channel("one")], Aibo_Channel_Chats_Seen=[{"channel": "chan_one", "message": "cmsg_b"}])
        self.assertTrue(Receipts(MagicMock()).sync(store, DUET))
        self.assertEqual({note.key: note.unread for note in store.items(DUET)}, {"d:cmsg_a": 0, "d:cmsg_b": 0, "d:cmsg_c": 1})

    def test_the_user_s_own_last_message_can_be_the_one_seen(self):
        store = self.filled()
        self.list([channel("one")], Aibo_Channel_Chats_Seen=[{"channel": "chan_one", "message": "cmsg_q"}])
        self.assertEqual(list(duet.viewed(self.groups(store))), ["d:cmsg_a"])

    def test_a_mark_that_leads_nowhere_reads_nothing(self):
        store = self.filled()
        for mark in ([], [{"channel": "chan_one", "message": "cmsg_gone"}], [{"channel": "chan_two", "message": "cmsg_c"}], [None, {"channel": 3}]):
            self.list([channel("one")], Aibo_Channel_Chats_Seen=mark)
            self.assertEqual(list(duet.viewed(self.groups(store))), [])

    def test_a_channel_put_away_after_it_was_seen_is_read(self):
        store = self.filled()
        self.list([channel("one", is_archived=True)], Aibo_Channel_Chats_Seen=[{"channel": "chan_one", "message": "cmsg_c"}])
        self.assertEqual(sorted(duet.viewed(self.groups(store))), ["d:cmsg_a", "d:cmsg_b", "d:cmsg_c"])

    def test_settings_caught_half_written_stop_no_other_app(self):
        store = self.filled()
        for broken in (b"<?xml version='1.0'?><plist><dict><key>Aibo", b"", plistlib.dumps(["no", "dictionary"])):
            path = self.root / duet.SETTINGS
            path.write_bytes(broken)
            self._new(path)
            with self.subTest(broken=broken[:20]):
                self.assertFalse(Receipts(MagicMock()).sync(store, DUET))
                with self.assertRaises((OSError, ValueError)):
                    self.scan()

    def test_news_of_a_project_is_read_once_duet_has_none_of_it_any_more(self):
        store = self.store()
        project = {"id": "chan_plan", "name": "Atlas", "last_message_at": when(NOW + 5), "has_news": True}
        self.list(Aibo_Projects_Kept=[project])
        self.collect(store, NOW + 6, NOW)
        [first] = store.items(DUET)
        self.assertEqual(list(duet.viewed(self.groups(store))), [])
        self.list(Aibo_Projects_Kept=[{**project, "last_message_at": when(NOW + 9)}])
        self.collect(store, NOW + 10, NOW)
        self.assertEqual(list(duet.viewed(self.groups(store))), [first.key], "later news takes the place of the earlier")
        self.list(Aibo_Projects_Kept=[{**project, "last_message_at": when(NOW + 9), "has_news": False}])
        self.assertEqual(len(list(duet.viewed(self.groups(store)))), 2)

    def test_news_counts_as_seen_when_duet_leaves_the_word_out_and_not_when_it_is_unclear(self):
        project = {"id": "chan_plan", "name": "Atlas", "last_message_at": when(NOW + 5)}
        for more, read in (({}, True), ({"has_news": False}, True), ({"has_news": None}, False), ({"has_news": "no"}, False), ({"last_message_at": None}, False),
                           ({"has_news": True, "last_message_at": "soon"}, False), ({"last_message_at": when(NOW + 1)}, False)):
            with self.subTest(noted=more):
                self.list(Aibo_Projects_Kept=[{**project, **more}])
                self.assertEqual(bool(list(duet.viewed({"chan_plan": [(f"{duet.NEWS}chan_plan:1", NOW + 5)]}))), read)

    def test_a_project_that_is_not_listed_any_more_stays_as_it_was(self):
        store = self.store()
        self.list(Aibo_Projects_Kept=[{"id": "chan_plan", "name": "Atlas", "last_message_at": when(NOW + 5), "has_news": True}])
        self.collect(store, NOW + 6, NOW)
        self.list(Aibo_Projects_Kept=[])
        self.assertEqual(list(duet.viewed(self.groups(store))), [])


if __name__ == "__main__":
    unittest.main()
