"""Shared test harness: a Chromium for Playwright and a tiny static file server.

The page has no build step, so the tests drive the real files. Chromium is
normally the one Playwright installed:

    python3 -m playwright install chromium

If it cannot start (a minimal container without every shared library), set
CHROME_BIN to a Chromium binary and EXTRA_LIBS to a folder holding the missing
.so files; both are used only for the test run.
"""
import functools
import http.server
import os
import threading

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def launch(playwright):
    """Launch Chromium, preferring a browser Playwright can start by itself."""
    env = dict(os.environ)
    extra = os.environ.get("EXTRA_LIBS")
    if extra:
        env["LD_LIBRARY_PATH"] = extra + (":" + env["LD_LIBRARY_PATH"] if env.get("LD_LIBRARY_PATH") else "")
    exe = os.environ.get("CHROME_BIN")

    attempts = []
    if exe:
        attempts.append(dict(executable_path=exe, env=env))
    attempts.append(dict())
    if extra or exe:
        attempts.append(dict(env=env))

    last = None
    for kwargs in attempts:
        try:
            return playwright.chromium.launch(args=["--no-sandbox"], **kwargs)
        except Exception as exc:  # noqa: BLE001 - report the last failure
            last = exc
    raise SystemExit("Chromium could not start. Install it with "
                     "`python3 -m playwright install chromium`, or set CHROME_BIN "
                     "and EXTRA_LIBS.\nLast error: %s" % last)


class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve(directory=ROOT):
    """Serve a directory on a free port; returns (base_url, shutdown_callable)."""
    handler = functools.partial(_Quiet, directory=directory)
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return "http://127.0.0.1:%d" % port, httpd.shutdown


def block_ads(page):
    """Stop the page from reaching ad servers, so tests do not depend on network."""
    def handler(route):
        url = route.request.url
        if any(host in url for host in ("googlesyndication", "doubleclick", "googleadservices", "google.com/pagead")):
            route.abort()
        else:
            route.continue_()
    page.route("**/*", handler)
