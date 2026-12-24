"""Replies from Claude Duet, as its desktop app keeps them, and word of news in Claude's Projects. Read-only.

Duet works on Anthropic's servers. So that its window is not empty when it opens, the desktop app keeps every channel's
messages in a file of its own, and in its settings the list of channels, the folders they are in and the last message
that was seen in each. Both catch up only while the app is open.

Duet lists the user's Projects of Claude, too. Of those it notes when something was said last and whether that is news,
while their words are only as new as the last time one was opened there. So a Project is told as having news, and what was
said in it is not read.

None of this is documented, so nothing in it is taken on trust.
"""
from datetime import datetime
import functools
import json
import logging
import plistlib
import re
import time
from xml.parsers.expat import ExpatError

from feeds import NAMES, UUID, Note, clean
import system

LIBRARY = system.duet_library()
# In that folder: the app's settings, and the messages of an account's channels.
SETTINGS = "Preferences/Q6L2SF6YDW.com.anthropic.aibo.macOS.v2.plist"
TALKS = "Application Support/com.anthropic.aibo.macOS/accounts/{account}/claude.ai/orgs/{team}/aibo-threads"
# The only notes in the settings that are looked at, each kept once for every account and team.
CHANNELS, FOLDERS, HOME = "Aibo-Channels-Kept", "Aibo-Channel-Groups-Kept", "Aibo-Agents"
PROJECTS, LAST_SEEN = "Aibo-Projects-Kept", "Aibo-Channel-Chats-Seen"
NOTE = re.compile(rf".*-account-({UUID})/org/({UUID})/({'|'.join((CHANNELS, FOLDERS, HOME, PROJECTS, LAST_SEEN))})")
APP = NAMES.index("Claude Duet")
CHANNEL_ID = re.compile(r"chan_[A-Za-z0-9]{1,64}")
MESSAGE_ID = re.compile(r"cmsg_[A-Za-z0-9]{1,128}")
# What an icon and a color may be called. Duet puts a word of its own before some names of icons.
LOOK = re.compile(r"(?:Aibo\d*_)?([A-Za-z]{1,40})")
REPLY = "assistant"
# What the app calls itself inside. The main chat of somebody who gave their Duet no name is kept under it, and it is no name to show.
INSIDE, UNNAMED = "Aibo", "Duet"
# What the keys of the notes begin with: a reply, and the news of a Project.
SAID, NEWS = "d:", "dn:"
# How far back a look goes. What was said while Duet was closed reaches this computer late, and this late it still comes in.
# It has to be shorter than the time the history holds what was read, or that would come back as new.
REACH = 7 * 86400
# What could not be read, already written down, so that each is said once and not at every look.
_told = set()


def _broken(what, where, error):
    """Say once that a part of Duet cannot be read now, without a name of the user's."""
    if (where, type(error).__name__) not in _told:
        _told.add((where, type(error).__name__))
        logging.warning("Duet, %s cannot be read now and is read again later: %s", what, type(error).__name__)


def _time(value):
    """A moment as Duet writes it, in seconds, or None. One without its time zone could be hours off."""
    try:
        moment = datetime.fromisoformat(value)
        return moment.timestamp() if moment.tzinfo else None
    except (TypeError, ValueError, OverflowError):
        return None


def _marker(path):
    stat = path.stat()
    return stat.st_mtime_ns, stat.st_size


def _entries(kind, value):
    """The entries of one note in the settings. Where not one can be made out among some, its format has changed."""
    given = json.loads(value)
    found = [entry for entry in given if isinstance(entry, dict)] if isinstance(given, list) else None
    if found is None or given and kind in (CHANNELS, PROJECTS) and not _named(found):
        raise ValueError("Unknown Duet settings format")
    return found


@functools.lru_cache(maxsize=1)
def _noted(path, _marker):
    """The notes looked at in the settings: by account and team, and then by name.

    One that cannot be made out is left out, and takes with it only what it is for: the folders, or what was seen. Only
    where that leaves no list of channels at all there is nothing to go by, and that is an error.
    """
    found, lost = {}, None
    try:
        settings = plistlib.loads(path.read_bytes())
    except (plistlib.InvalidFileException, ExpatError) as error:
        raise ValueError("Duet's settings are only half written") from error
    if not isinstance(settings, dict):
        raise ValueError("Unknown Duet settings format")
    for name, value in settings.items():
        if not (match := NOTE.fullmatch(name)):
            continue
        account, team, kind = match.groups()
        try:
            found.setdefault((account, team), {})[kind] = _entries(kind, value)
        except (TypeError, ValueError) as error:
            _broken(f"the note {kind}", name, error)
            lost = error if kind == CHANNELS else lost
    if lost and not any(CHANNELS in notes for notes in found.values()):
        raise lost
    return found


def here():
    """Whether Duet's app has a folder on this computer. What is inside is not looked at: macOS guards it, and may ask the
    user about whoever looks there."""
    return LIBRARY is not None and LIBRARY.parent.exists()


def noted():
    if LIBRARY is None:
        raise FileNotFoundError("Duet is not read on this system")
    path = LIBRARY / SETTINGS
    return _noted(path, _marker(path))


def _is(pattern, value):
    return isinstance(value, str) and pattern.fullmatch(value) is not None


def _named(entries, field="id"):
    """The entries that name a channel, by its id."""
    return {entry[field]: entry for entry in entries if _is(CHANNEL_ID, entry.get(field)) and isinstance(entry.get("name"), str)}


def _look(entry):
    names = {field: LOOK.fullmatch(entry[field]) for field in ("icon", "color") if isinstance(entry.get(field), str)}
    return {field: match[1][0].lower() + match[1][1:] for field, match in names.items() if match}


def _later(found, name, entry, value):
    """Take over what is said of a channel or Project, unless there is a later word on it already.

    Two accounts of one team keep the same ones, and what one left behind long ago must not stand over the other. Where both
    are as late, the one with news counts: a line too many can be read, one that is missing cannot.
    """
    word = _time(entry.get("last_message_at")) or 0, entry.get("has_news") is True
    if name not in found or word > found[name][0]:
        found[name] = word, value


def projects():
    """The user's Projects of Claude, by id, as Duet lists them."""
    found = {}
    for notes in noted().values():
        for name, entry in _named(notes.get(PROJECTS, ())).items():
            _later(found, name, entry, entry)
    return {name: entry for name, (_, entry) in found.items()}


def _talks():
    """For every account and team what it saw last, and its channels and main chat by id: the entry and the file of each.

    Never a Project, also where Duet should list one among the channels: its words are not read.
    """
    others = projects()
    for (account, team), notes in noted().items():
        folder = LIBRARY / TALKS.format(account=account, team=team)
        home = {name: {**entry, "name": UNNAMED if entry["name"] == INSIDE else entry["name"]} for name, entry in _named(notes.get(HOME, ()), "channelId").items()}
        seen = {entry["channel"]: entry.get("message") for entry in notes.get(LAST_SEEN, ()) if isinstance(entry.get("channel"), str)}
        yield seen, {name: (entry, folder / (name + ".json")) for name, entry in {**home, **_named(notes.get(CHANNELS, ()))}.items() if name not in others}


def channels():
    """Every channel in use and the user's main chat with their Duet: its id, its name and the file its messages are in."""
    for _, talks in _talks():
        yield from ((name, clean(entry["name"], 96), path) for name, (entry, path) in talks.items() if not entry.get("is_archived"))


def looks():
    """What the user gave each channel and each Project, by id: an icon, a color, and the folder a channel is in."""
    found = {}
    for notes in noted().values():
        folders = {name: clean(folder["name"], 96) for folder in notes.get(FOLDERS, ()) if isinstance(folder.get("name"), str) and isinstance(folder.get("channels"), list)
                   for name in folder["channels"] if isinstance(name, str)}
        for name, entry in _named(notes.get(HOME, ()), "channelId").items():
            _later(found, name, entry, {})
        for name, entry in _named(notes.get(CHANNELS, ())).items():
            _later(found, name, entry, {**_look(entry), **({"folder": folders[name]} if name in folders else {})})
    return {**{name: look for name, (_, look) in found.items()}, **{name: {**_look(entry), "project": True} for name, entry in projects().items()}}


def _message(raw):
    """Whether this is a message as Duet keeps one."""
    return (isinstance(raw, dict) and _is(MESSAGE_ID, raw.get("uuid")) and isinstance(raw.get("sender"), str)
            and isinstance(raw.get("content"), list) and all(isinstance(part, dict) for part in raw["content"]) and _time(raw.get("created_at")) is not None)


def _words(message):
    """The words of a finished reply, or nothing: of what the user said, and of a reply that is still being written."""
    parts = [part for part in message["content"] if part.get("type") == "text" and isinstance(part.get("text"), str)]
    if message["sender"] != REPLY or message.get("stop_reason") != "end_turn" or any(part.get("is_closed") is False for part in parts):
        return ""
    return clean(" ".join(part["text"] for part in parts))


# More than anybody has channels: with fewer places than channels every file would be read again at every look.
@functools.lru_cache(maxsize=2048)
def _messages(path, _marker):
    talk = json.loads(path.read_bytes())
    given = talk.get("messages") if isinstance(talk, dict) else None
    if not isinstance(given, list):
        raise ValueError("Unknown Duet channel format")
    found = [raw for raw in given if _message(raw)]
    # Where not one message, or not one reply, can be made out among some, the format has changed. That is an error, or Duet
    # would fall silent without a word.
    replies = any(isinstance(raw, dict) and raw.get("sender") == REPLY for raw in given)
    if given and not found or replies and not any(message["sender"] == REPLY for message in found):
        raise ValueError("Unknown Duet message format")
    return tuple((message["uuid"], _time(message["created_at"]), _words(message)) for message in found)


def messages(path):
    """The messages in a channel's file, in its order: the id of each, its time, and its words if it is a finished reply.

    One that is damaged is left out. A channel that was never opened on this computer has no file, and so no messages.
    """
    try:
        return _messages(path, _marker(path))
    except FileNotFoundError:
        return ()


def _news(name, project):
    """The note that a Project has news, or None."""
    at = _time(project.get("last_message_at"))
    return Note(APP, f"{NEWS}{name}:{round(at * 1000)}", name, clean(project["name"], 96), "", at) if project.get("has_news") is True and at is not None else None


def scan(since):
    """The finished replies of every channel, and the Projects that have news.

    A channel that cannot be read holds up no other. If not one can be and there is no news either, the look fails.
    """
    begin, read, failed = min(since, time.time() - REACH), 0, None
    news = [note for name, project in projects().items() if (note := _news(name, project)) and note.at >= begin]
    yield from news
    for name, title, path in list(channels()):
        try:
            talk = messages(path)
        except (OSError, ValueError) as error:
            _broken("a channel", path, error)
            failed = error
            continue
        read += 1
        yield from (Note(APP, SAID + key, name, title, words, at) for key, at, words in talk if words and at >= begin)
    if failed and not read and not news:
        raise failed


# The store is handed all that was said lately, also after a start, and leaves out what was said before Duet was connected.
scan.whole = True


def _old_news(project, notes):
    """Keys of the news of a Project that is none any more: Duet notes that nothing is new, or there is later news in its place.

    Where nothing is new Duet leaves the word out. One that is there and cannot be made out says nothing, nor does a Project
    without a time, or with one from before the news.
    """
    last = _time(project.get("last_message_at"))
    new = project.get("has_news", False)
    if last is None or not isinstance(new, bool):
        return
    yield from (key for key, at in notes if key.startswith(NEWS) and (at < last if new else at <= last))


def viewed(groups):
    """Keys of the replies up to the last message Duet notes as seen in their channel, and of news that is none any more.

    A mark that names no message in the channel's file says nothing.
    """
    listed = projects()
    for target in groups.keys() & listed.keys():
        yield from _old_news(listed[target], groups[target])
    # Each account has its own mark and its own file, and a channel the user has put away since was seen all the same.
    for seen, talks in _talks():
        for target in groups.keys() & talks.keys() & seen.keys():
            try:
                order = [key for key, _, _ in messages(talks[target][1])]
            except (OSError, ValueError):
                continue
            read = {SAID + key for key in order[:order.index(seen[target]) + 1]} if seen[target] in order else ()
            yield from (key for key, _ in groups[target] if key in read)
