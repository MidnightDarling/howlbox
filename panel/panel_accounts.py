"""The accounts Howlbox asks for itself. Leave to ask one is given with the same switch as for any other app, and is what
opens its window to sign in. Without the leave no sign-in is kept, whoever took it back, and whenever.
"""
import threading

from panel_prefs import IDS
from panel_words import SIGN_IN


class Accounts:
    """`made` maps an app to its account, `refresh` asks an app's vendor anew, and `language` says what the window is titled in."""

    def __init__(self, made, refresh, language):
        self._made, self._refresh, self._language = made, refresh, language
        # What each account was last told. Nothing yet: so a start without the leave deletes what an earlier one left behind.
        self._had = {}
        self._lock = threading.Lock()

    def sign_in(self, app):
        """Open the window to sign in to an app's account, if it has one. Its usage is asked for as soon as somebody has."""
        account = self._made.get(app)
        if account:
            account.sign_in(SIGN_IN[self._language()], lambda: self._refresh(IDS[app]))

    def signing(self):
        """The apps whose window to sign in is open."""
        return {app for app, account in self._made.items() if account.signing()}

    def follow(self, leave):
        """Tell each account whether there is leave to ask it, if that has changed.

        `leave` answers the apps with leave. It is called here, under the lock: whoever looked at the settings earlier and
        comes later must not undo what the user has decided in between.
        """
        with self._lock:
            leave = leave()
            for app, account in self._made.items():
                if self._had.get(app) != (app in leave):
                    self._had[app] = app in leave
                    account.follow(app in leave)
