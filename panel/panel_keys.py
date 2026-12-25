"""What Tab reaches in the windows on macOS.

By itself the web engine there passes over buttons, switches, checks and links that have no `tabindex`, unless Keyboard
navigation is switched on in the system's settings. It has a setting of its own that lets Tab reach them in one view, and
`pywebview` leaves that off. With it Option and Tab together pass over them instead. It changes nothing for the pointer; a
`tabindex` on every button would (`scripts/arrows.js`).
"""
import logging


def reach(window):
    """Let Tab reach every control in `window`. Called on the thread that draws the windows, once its page is there.

    macOS has this setting since 12.3. An older one is left as it is.
    """
    try:
        view = window.native.contentView()
        # A window that was closed meanwhile has none any more.
        if view is None:
            return
        settings = view.configuration().preferences()
        if settings.respondsToSelector_("setTabFocusesLinks:"):
            settings.setTabFocusesLinks_(True)
    except Exception as error:
        logging.warning("Tab may pass over the buttons of a window: %s", type(error).__name__)


def watch(window):
    """See to it that Tab reaches every control in `window` as soon as its page is there: only then has it a web view."""
    def loaded():
        from PyObjCTools import AppHelper

        AppHelper.callAfter(reach, window)

    window.events.loaded += loaded
