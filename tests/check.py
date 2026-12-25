import json
import os
import pathlib

from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parents[1]


def read_json(path):
    return json.loads((root / path).read_text(encoding="utf-8"))


ru = read_json("src/locales/ru.json")
items = read_json("public/assets/items.json")
sprinkler = items["o599"]["name"]
iridium = items["o645"]["name"]
assert sprinkler and iridium and iridium != items["o645"]["en"]

with sync_playwright() as pp:
    b = pp.chromium.launch(headless=True, executable_path=pp.chromium.executable_path)
    p = b.new_page(viewport=dict(width=1440, height=900), locale="ru-RU")
    p.set_default_timeout(4000)
    p.on("pageerror", lambda e: print(e))
    p.on("console", lambda m: print(m.text[:120]) if m.type == "error" else None)
    p.goto("http://127.0.0.1:5177")
    p.locator("#boot").wait_for(state="detached", timeout=15000)

    for d in (pathlib.Path(os.environ["APPDATA"]) / "StardewValley/Saves").glob(
        "*_*[0-9]"
    ):
        p.set_input_files("#file", d / d.name)
        p.wait_for_timeout(650)
        print(
            p.locator("#toast").inner_text(),
            p.evaluate("JSON.parse(localStorage['farm-plan']).items.length"),
        )
    p.click("#title")
    p.click("#new")
    p.wait_for_timeout(200)
    p.click('.card[data-id="Barn"]')
    p.mouse.click(850, 420)
    print(p.evaluate("localStorage['farm-plan']"))
    p.click("#undo")
    p.click("#redo")
    for ext in ["png", "json"]:
        p.click("#export")
        with p.expect_download() as download:
            p.click("#" + ext)
        print(download.value.suggested_filename)
        download.value.path()
        if ext == "json":
            path = download.value.path()
            p.click("#undo")
            p.set_input_files("#file", path)
            p.wait_for_function(
                "JSON.parse(localStorage['farm-plan']).items.length===1"
            )
            p.click("#select")
            p.mouse.move(850, 420)
            p.mouse.down()
            p.mouse.move(980, 435)
            p.mouse.up()
            assert p.evaluate("JSON.parse(localStorage['farm-plan']).items[0].x") != 37
            p.click("#erase")
            p.mouse.click(980, 435)
            assert p.evaluate("JSON.parse(localStorage['farm-plan']).items.length") == 0
            p.click("#water")
            p.click("#grid")
            p.click("#season")
            p.get_by_text(ru["summer"], exact=True).click()
            p.fill("#search", sprinkler.lower())
            assert p.locator(".card").count() == 3
            p.click("#language")
            assert p.locator("html").get_attribute("lang") == "en"
            assert p.locator(".card").count() == 3
            assert "Iridium Sprinkler" in p.inner_text("#list")
            p.reload()
            p.locator("#boot").wait_for(state="detached", timeout=15000)
            p.wait_for_function(
                "document.querySelector('#season').textContent.trim()==='Summer'"
            )
            p.fill("#search", "Sprinkler")
            p.locator('.card[data-id="o645"]').wait_for()
            p.click("#language")
            assert p.locator('.card[data-id="o645"] span').inner_text() == iridium
    print("UI OK")
    b.close()
