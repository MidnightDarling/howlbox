"""Keys in the windows on macOS: what Tab reaches, and when the panel takes them.

By itself the web engine there passes over buttons, switches, checks and links that have no `tabindex`, unless Keyboard
navigation is switched on in the system's settings. It has a setting of its own that lets Tab reach them in one view, and
`pywebview` leaves that off. With it Option and Tab together pass over them instead. It changes nothing for the pointer; a
`tabindex` on every button would (`scripts/arrows.js`).

The panel is made not to take the keyboard: it must never take it from the app the user is typing in. It takes it once the
user has pressed the panel. `pywebview` lets a window take the keyboard for good or never. For good will not do: the system
swallows the press that brings such a window its keys, and each time the panel is shown it would take them. So the panel may
take them for one moment only, right after a press has reached its page.
"""
import logging

import panel_closing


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


def take(native):
    """Give the keyboard to the panel's window. If the press has led away from it, as into the hall, it is left as it is."""
    try:
        if native.isKeyWindow() or not native.isVisible():
            return
        # What `pywebview` answers when the system asks whether this window may take the keyboard.
        native.focus = True
        try:
            native.makeKeyWindow()
        finally:
            native.focus = False
    except Exception as error:
        logging.warning("The panel could not take the keyboard: %s", type(error).__name__)


def listen(window):
    """Give `window` the keyboard after each press in it. Called on the thread that draws the windows.

    `pywebview` closes a window that has the keyboard with Command and W. With the panel the program would end, for a key
    that may have been meant for the app the user came from: the panel takes no notice of it.
    """
    import AppKit
    from PyObjCTools import AppHelper

    native = window.native

    def let_go(event):
        if event.window() == native:
            # Only after this: the press itself goes to the page first, as in a window that takes no keys.
            AppHelper.callAfter(take, native)
        return event

    def pressed(event):
        # What the key writes with Command held, as `pywebview` asks: on a Russian or Greek keyboard it is another letter without it.
        closes = event.modifierFlags() & AppKit.NSEventModifierFlagCommand and (event.characters() or "").lower() == "w"
        # While another window of ours has the keyboard, such as the hall, it is that one's to answer.
        return None if closes and AppKit.NSApp.keyWindow() in (None, native) else event

    AppKit.NSEvent.addLocalMonitorForEventsMatchingMask_handler_(AppKit.NSEventMaskLeftMouseUp, let_go)
    AppKit.NSEvent.addLocalMonitorForEventsMatchingMask_handler_(AppKit.NSEventMaskKeyDown, pressed)


def watch(window, listens=False):
    """See to the keys of `window` as soon as its page is there: only then has it a web view.

    One that `listens` was made not to take the keyboard, and takes it once it was pressed.
    """
    def begin():
        from PyObjCTools import AppHelper

        AppHelper.callAfter(listen, window)

    # The page can be loaded again; the window stays the same one.
    begin = panel_closing.once(begin)

    def loaded():
        from PyObjCTools import AppHelper

        AppHelper.callAfter(reach, window)
        if listens:
            begin()

    window.events.loaded += loaded
