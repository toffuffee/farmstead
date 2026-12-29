"""Verify localized previews without JavaScript and the editor's share URLs."""
from pathlib import Path
import sys
import functools
import http.server
import threading
from playwright.sync_api import sync_playwright


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


pages = "--pages" in sys.argv
directory = Path(__file__).resolve().parents[1] / ("release/pages" if pages else "dist")
with http.server.ThreadingHTTPServer(
    ("127.0.0.1", 0), functools.partial(Handler, directory=directory)
) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}"
    if pages:
        url += "/farmstead"
    browser = pw.chromium.launch(executable_path=pw.chromium.executable_path)
    bot = browser.new_page(java_script_enabled=False)
    bot.goto(url + "/")
    assert bot.locator('[property="og:locale"]').get_attribute("content") == "en_US"
    for selector in ['[property="og:image"]', '[name="twitter:image"]']:
        assert bot.locator(selector).get_attribute("content").endswith("/share-en.png")
    for lang, locale, image in [("ru","ru_RU","share.png"),("en","en_US","share-en.png")]:
        bot.goto(f"{url}/{lang}/")
        if pages:
            assert bot.locator('link[rel="canonical"]').get_attribute("href") == f"https://toffuffee.github.io/farmstead/{lang}/"
        assert bot.locator('[property="og:locale"]').get_attribute("content") == locale
        for selector in ['[property="og:image"]','[name="twitter:image"]']:
            assert bot.locator(selector).get_attribute("content").endswith("/"+image)
        assert bot.request.get(url+"/"+image).headers["content-type"] == "image/png"
        page = browser.new_page(locale=locale.replace("_","-"))
        page.set_default_timeout(5000)
        page.goto(url)
        page.wait_for_selector(".card")
        assert page.url == f"{url}/{lang}/"
        badge = page.locator("#language b")
        assert badge.inner_text() == lang.upper()
        notice = page.locator("footer")
        original = notice.inner_text()
        assert "ConcernedApe" in original and "Stardew Valley" in original
        if lang == "en":
            assert original.endswith("used with permission.")
        for width, height in [(1280, 800), (375, 667), (667, 375)]:
            page.set_viewport_size({"width": width, "height": height})
            box = notice.bounding_box()
            canvas = page.locator("canvas").bounding_box()
            assert box["y"] + box["height"] <= height + 1
            assert canvas["height"] > 0 and canvas["y"] + canvas["height"] <= box["y"] + 1
            assert notice.evaluate("el => el.scrollWidth <= el.clientWidth")
        page.set_viewport_size({"width": 1280, "height": 800})
        other = "en" if lang == "ru" else "ru"
        page.click("#language")
        assert notice.inner_text() != original
        assert page.url == f"{url}/{other}/"
        assert badge.inner_text() == other.upper()
        page.reload()
        page.wait_for_selector(".card")
        assert badge.inner_text() == other.upper()
        for path, expected in [("/",other), (f"/{lang}/",lang)]:
            page.goto(url+path)
            page.wait_for_selector(".card")
            assert page.locator("html").get_attribute("lang") == expected
            assert badge.inner_text() == expected.upper()
        page.close()
    browser.close()
    server.shutdown()
    print("Russian and English static cards, language selection and links OK")
