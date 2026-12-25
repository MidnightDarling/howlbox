"""Leave to ask an app's vendor for its usage: the part of the link to the real records that gives it and takes it back.

The leave is the user's, app by app: the switch on an app's usage card gives it, and the same switch takes it back. It is
kept in the settings (`usage_allowed`) and only ever together with a connection (`panel_prefs.py`).
"""
from vendor_tool import SignedOut
from panel_prefs import IDS, allowing, connected, forbidding


class Leave:
    """What the service (`service.py`) takes in to give and take back the leave. It has `change`, `_asking`, `_able` and `_accounts`."""

    def _asking_app(self, name):
        """The place in feeds.NAMES of an app that asks for its usage, by the name the page has for it."""
        if not isinstance(name, str) or name not in IDS or IDS.index(name) not in self._asking:
            raise ValueError("not an app that asks for its usage")
        return IDS.index(name)

    def allow(self, name):
        """Let one app ask its vendor for usage: only a connected app that is offered the switch.

        Whether it is connected is what the settings' file says now: another panel may have disconnected it.
        Allowing an app that is allowed already changes nothing, so it cannot bring the next question forward.
        """
        app = self._asking_app(name)
        able = self._able(app)

        def alter(prefs):
            if not able or not connected(prefs)[app]:
                raise ValueError("not an app that can be allowed now")
            return allowing(prefs, app)
        self.change(alter)
        if self._asking[app].failed_with(SignedOut) or app in self._accounts.signing():
            self._accounts.sign_in(app)
        return True

    def take_back(self, name):
        """Let one app ask its vendor for usage no longer: the user switched it off. The app stays connected.

        What its vendor told is dropped at once, here and in its file, and so is a sign-in that was kept for asking
        (`change`). What the app leaves on this computer is read as before. Taken back twice, it is taken back.
        """
        app = self._asking_app(name)
        self.change(lambda prefs: forbidding(prefs, app))
        return True
