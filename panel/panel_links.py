"""Opening a reply's conversation in its own app, the way the existing panel does."""
import logging
import re

import duet
import feeds
import grok
import system
from desktop_feeds import HERMES_ID

GROK = feeds.NAMES.index("Grok")
HERMES = feeds.NAMES.index("Hermes")
CLAUDE = feeds.NAMES.index("Claude Code")


def address(note):
    """The link that opens a reply's conversation in its own app, or None. Only a well-formed target makes a link."""
    if note.app == HERMES and re.fullmatch(HERMES_ID, note.target):
        return "hermes://open/" + note.target
    if note.app == GROK and re.fullmatch(grok.BOT_ID, note.target):
        return "grokbot://app/v1/agent?id=" + note.target
    if note.app == 0 and re.fullmatch(feeds.UUID, note.target):
        return "codex://threads/" + note.target
    if note.app == 2 and re.fullmatch("local_" + feeds.UUID, note.target):
        return "claude://claude.ai/epitaxy/" + note.target
    if note.app == duet.APP and duet.CHANNEL_ID.fullmatch(note.target):
        # A Project is at home in Claude's own app, and there its words are. A channel has an address on the web.
        return ("claude://claude.ai/epitaxy/project/" if _is_news(note) else "https://claude.ai/duet/") + note.target
    return None


def _is_news(note):
    return note.app == duet.APP and note.key.startswith(duet.NEWS)


def _bring_forward(note):
    link = address(note)
    if link:
        try:
            if link.startswith("https:"):
                # The browser has web addresses, unless they are handed to the app itself.
                system.open_in(note.app, link)
            else:
                system.open_uri(link)
            return
        except OSError:
            logging.warning("The link for %s could not be opened", feeds.NAMES[note.app])
    system.foreground(CLAUDE if _is_news(note) else note.app)
    if not note.target:
        return
    if note.app == 1 and re.fullmatch(feeds.UUID, note.target):
        system.open_antigravity(note.target)


def jump(note):
    """Bring a reply's conversation to the front in its own app, as far as that app allows.

    It runs on a thread of its own, so a failure is written down here or it would be lost.
    """
    try:
        _bring_forward(note)
    except Exception as error:  # Whatever the app or the system refuses, the panel carries on.
        logging.warning("The conversation in %s could not be opened: %s", feeds.NAMES[note.app], type(error).__name__)
