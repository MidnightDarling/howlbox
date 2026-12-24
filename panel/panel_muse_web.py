"""muse.ai as Howlbox meets it: the window in which the user signs in, and the hidden view that puts the question. macOS only.

What keeps the user signed in lies in a store of its own, which the system's web engine looks after. Nothing here reads
it. All views live on the thread that draws the windows. When one has done its work, or the leave is gone, it is emptied
at once: a page that lived on could still talk to Muse, and store a sign-in that was just deleted.
"""
import logging
from pathlib import Path
import threading
import time

SCRIPT = Path(__file__).with_name("muse_usage.js")
SITE = ("https", "muse.ai")
HOME = "https://muse.ai/"
# A small picture of Muse's own site. From there the site can be asked without loading, and running, its whole page.
QUIET = HOME + "images/favicon/app-squiggle.svg"
# The seconds a question may take, and between two looks at whether the quiet page is there.
PATIENCE, GLANCE = 30, .2
# While the window is open: the seconds between two looks at what it shows, and until it is asked again whether somebody has
# signed in although no page was loaded anew. Each time that doubles, up to the last figure.
LOOK, FIRST, SELDOM = .5, 15, 240
# The seconds after which a deleted sign-in is deleted once more, for an answer that was still on its way.
SETTLE = 5
SIZE = ((0, 0), (480, 720))


def on_main(act):
    from PyObjCTools import AppHelper

    AppHelper.callAfter(act)


def later(seconds, act):
    from PyObjCTools import AppHelper

    AppHelper.callLater(seconds, act)


def _identifier(name):
    import Foundation

    return Foundation.NSUUID.alloc().initWithUUIDString_(name)


def view_of(store, frame=((0, 0), (0, 0))):
    """An empty view that keeps what it is given in the store of this name and nowhere else."""
    import WebKit

    setup = WebKit.WKWebViewConfiguration.alloc().init()
    setup.setWebsiteDataStore_(WebKit.WKWebsiteDataStore.dataStoreForIdentifier_(_identifier(store)))
    return WebKit.WKWebView.alloc().initWithFrame_configuration_(frame, setup)


def load(view, address):
    import Foundation

    view.loadRequest_(Foundation.NSURLRequest.requestWithURL_(Foundation.NSURL.URLWithString_(address)))


def empty(view):
    """End the page in a view, and all it is doing."""
    view.stopLoading()
    view.setUIDelegate_(None)
    view.setNavigationDelegate_(None)
    view.loadHTMLString_baseURL_("", None)
    view.removeFromSuperview()


def place(view):
    """The scheme and host of the page in a view."""
    address = view.URL()
    return (str(address.scheme()), str(address.host())) if address is not None else (None, None)


def put(view, known, told):
    """Put the question in a view that shows something of muse.ai, and hand `told` the answer, or None where there is none."""
    import WebKit

    def answered(answer, error):
        # Nothing may be handed back to the web engine: it takes that for an error, and ends the program.
        told(None if error or answer is None else dict(answer))

    # In a world of its own the page can neither see the question nor change what it is made of.
    view.callAsyncJavaScript_arguments_inFrame_inContentWorld_completionHandler_(
        SCRIPT.read_text("utf8"), {"known": known}, None, WebKit.WKContentWorld.worldWithName_("howlbox"), answered)


def erase(store):
    """Delete all that is kept in the store of this name, if there is one. None is made to find out."""
    import Foundation
    import WebKit

    # The web engine sets itself up with the first of these. Asked for its stores before that, it ends the program.
    WebKit.WKWebViewConfiguration.alloc().init()
    stores = WebKit.WKWebsiteDataStore

    def found(names):
        if store.lower() in {str(name.UUIDString()).lower() for name in names}:
            stores.dataStoreForIdentifier_(_identifier(store)).removeDataOfTypes_modifiedSince_completionHandler_(
                stores.allWebsiteDataTypes(), Foundation.NSDate.dateWithTimeIntervalSince1970_(0), lambda: None)

    stores.fetchAllDataStoreIdentifiers_(found)


class Question:
    """One question, put from a quiet page of Muse's. It ends once: with an answer, out of time, or cut off."""

    def __init__(self, store, known):
        self._store, self._known = store, known
        self._view, self._told, self._over = None, None, False
        self._came = threading.Event()

    def begin(self):
        if self._over:
            return
        try:
            self._view = view_of(self._store)
            load(self._view, QUIET)
            later(GLANCE, self._look)
        except Exception as error:
            logging.warning("muse.ai could not be opened: %s", type(error).__name__)
            self.end(None)

    def _look(self):
        if self._over:
            return
        if self._view.isLoading() or self._view.URL() is None:
            later(GLANCE, self._look)
        elif place(self._view) != SITE:
            self.end({"failed": "led elsewhere"})
        else:
            put(self._view, self._known, self.end)

    def end(self, answer):
        """Called on the thread that draws the windows. The first call counts."""
        if self._over:
            return
        self._over, self._told = True, answer
        view, self._view = self._view, None
        if view is not None:
            empty(view)
        self._came.set()

    def wait(self):
        """The answer, or None. Called on the thread that wants it."""
        if not self._came.wait(PATIENCE):
            on_main(lambda: self.end(None))
        return self._told


def _keeper():
    """The class whose object looks after a sign-in window: its pages, the windows they open, and its end."""
    import AppKit
    import objc

    try:
        return objc.lookUpClass("HowlboxMuseSignIn")
    except objc.error:
        pass

    class HowlboxMuseSignIn(AppKit.NSObject):
        def webView_createWebViewWithConfiguration_forNavigationAction_windowFeatures_(self, view, setup, action, features):
            return self.asked(setup, action)

        def webViewDidClose_(self, view):
            self.done(view.window())

        def webView_didFinishNavigation_(self, view, navigation):
            self.arrived(view)

        def windowWillClose_(self, note):
            self.done(note.object())

    return HowlboxMuseSignIn


class SignIn:
    """The window in which the user signs in on Muse's own page. `over(answer)` is called once: with the first answer, or None when it was shut."""

    def __init__(self, store, title, over):
        self._store, self._title, self._over = store, title, over
        self._keeper = None
        # Each window with its view. The first is the sign-in itself, the others are those its pages opened.
        self._windows = []
        # When to ask next whether somebody has signed in, and how long after that again. None while a question is out.
        self._due, self._pause = None, FIRST

    def open(self):
        if not self._over:
            return
        try:
            self._keeper = _keeper().alloc().init()
            self._keeper.asked, self._keeper.done, self._keeper.arrived = self._asked, self._done, self._arrived
            view = view_of(self._store, SIZE)
            self._show(view)
            load(view, HOME)
            later(LOOK, self._look)
        except Exception as error:
            logging.warning("The window to sign in to Muse could not be opened: %s", type(error).__name__)
            self.end(None)

    def _show(self, view):
        import AppKit

        style = AppKit.NSWindowStyleMaskTitled | AppKit.NSWindowStyleMaskClosable | AppKit.NSWindowStyleMaskResizable
        window = AppKit.NSWindow.alloc().initWithContentRect_styleMask_backing_defer_(SIZE, style, AppKit.NSBackingStoreBuffered, False)
        window.setReleasedWhenClosed_(False)
        window.setTitle_(self._title)
        view.setUIDelegate_(self._keeper)
        view.setNavigationDelegate_(self._keeper)
        window.setContentView_(view)
        window.setDelegate_(self._keeper)
        self._windows.append((window, view))
        window.center()
        window.makeKeyAndOrderFront_(None)
        AppKit.NSApplication.sharedApplication().activateIgnoringOtherApps_(True)

    def forward(self):
        """Bring the window the user is to go on in to the front."""
        import AppKit

        if self._windows:
            self._windows[-1][0].makeKeyAndOrderFront_(None)
            AppKit.NSApplication.sharedApplication().activateIgnoringOtherApps_(True)

    def _asked(self, setup, action):
        """A page wants a window. A link the user pressed is for their browser; what else a page opens belongs to signing in."""
        import AppKit
        import WebKit

        if not self._over:
            return None
        if action.navigationType() == WebKit.WKNavigationTypeLinkActivated:
            address = action.request().URL()
            if address is not None and str(address.scheme()) in ("https", "http"):
                AppKit.NSWorkspace.sharedWorkspace().openURL_(address)
            return None
        view = WebKit.WKWebView.alloc().initWithFrame_configuration_(SIZE, setup)
        self._show(view)
        return view

    def _done(self, window):
        """A window was closed, by the user or by its page. With the first one the sign-in is over."""
        if self._windows and window == self._windows[0][0]:
            return self.end(None)
        for pair in [pair for pair in self._windows if pair[0] == window]:
            self._windows.remove(pair)
            self._put_away(*pair)

    @staticmethod
    def _put_away(window, view):
        window.setDelegate_(None)
        empty(view)
        window.setContentView_(None)
        window.close()

    def _arrived(self, view):
        """A page was loaded. On Muse's own site that may be the way back from signing in."""
        if self._windows and view == self._windows[0][1] and place(view) == SITE:
            self._due, self._pause = 0, FIRST

    def _look(self):
        if not self._over:
            return
        # The title bar says whose page this is: the user is about to type a password into it.
        for window, view in self._windows:
            scheme, host = place(view)
            window.setSubtitle_(host if scheme == "https" and host else "")
        view = self._windows[0][1]
        if self._due is not None and time.monotonic() >= self._due and place(view) == SITE and not view.isLoading():
            self._due = None
            put(view, None, self._told)
        later(LOOK, self._look)

    def _told(self, answer):
        if not self._over:
            return
        if answer and answer.get("id"):
            return self.end(answer)
        # Where it failed, asking again helps no more than a new page would.
        if self._due is None and not (answer and answer.get("failed")):
            self._due, self._pause = time.monotonic() + self._pause, min(SELDOM, 2 * self._pause)

    def end(self, answer):
        """Called on the thread that draws the windows. The first call counts."""
        over, self._over = self._over, None
        if not over:
            return
        windows, self._windows = self._windows, []
        for pair in reversed(windows):
            self._put_away(*pair)
        self._keeper = None
        over(answer)


class Site:
    """muse.ai for one data folder, whose sign-in lies in the store called `store`."""

    def __init__(self, store):
        self._store = store
        self._question, self._window = None, None
        # Whether there is leave to ask, and how often that has changed.
        self._leave, self._turn = False, 0

    def keep(self):
        """There is leave to ask from now on: a sign-in made from here on is kept."""
        self._leave = True
        self._turn += 1

    def signing(self):
        """Whether the window to sign in is open."""
        return self._window is not None

    def ask(self, known):
        """Put the question and wait for its answer. Called on a thread of its own."""
        question = self._question = Question(self._store, known)
        # The leave may go before this is begun.
        on_main(lambda: question.begin() if self._leave else question.end(None))
        return question.wait()

    def sign_in(self, title, over):
        """Open the window to sign in. One that is open comes to the front."""
        def begin():
            if not self._leave:
                return
            if self._window:
                return self._window.forward()

            def ended(answer):
                self._window = None
                over(answer)

            self._window = SignIn(self._store, title, ended)
            self._window.open()

        on_main(begin)

    def erase(self):
        """The leave is gone: end whatever is going on with muse.ai, and then delete the sign-in."""
        self._leave = False
        self._turn += 1
        turn = self._turn
        # The question of now. One that is put when the leave has been given again is not meant.
        question, self._question = self._question, None

        def begin():
            for going in (question, self._window):
                if going:
                    going.end(None)
            erase(self._store)
            # An answer that was on its way may have been stored a moment later. Given leave again since, the user may have signed in anew.
            later(SETTLE, lambda: erase(self._store) if turn == self._turn else None)

        on_main(begin)
