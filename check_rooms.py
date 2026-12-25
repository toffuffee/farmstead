"""Exercise room editing against npm run dev or a static dist server."""
import json
import os
from playwright.sync_api import sync_playwright

url = os.getenv("FARMSTEAD_URL", "http://127.0.0.1:5177")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=pw.chromium.executable_path)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
    page.goto(url)
    page.wait_for_selector(".card")
    facades = []
    for level, kind in enumerate(["FarmHouse", "FarmHouse1", "FarmHouse2", "FarmHouse2"]):
        page.select_option("#house-level", str(level))
        assert page.evaluate("JSON.parse(localStorage['farm-plan']).rooms.house.kind") == kind
        facades.append(page.locator('[data-id="Farmhouse"] img').get_attribute("src"))
    assert len(set(facades)) == 3 and facades[2] == facades[3]
    page.click("#undo")
    assert page.input_value("#house-level") == "2"
    page.click("#title")
    page.click("#new")
    page.wait_for_function("() => !JSON.parse(localStorage['farm-plan']).items.length")

    def plan():
        return page.evaluate("JSON.parse(localStorage['farm-plan'])")

    def enter(room):
        page.select_option("#location select", room)
        page.wait_for_function("key => document.querySelector('#location select').value === key", arg=room)

    def center_place(item):
        page.click(f'.card[data-id="{item}"]')
        page.locator("canvas").click()

    page.click("#cat6")
    total = page.evaluate("""async () => {
        const base = document.querySelector('.card img').src;
        const items = await (await fetch(new URL("items.json", base))).json();
        return Object.values(items).filter(item => item.furnitureType).length;
    }""")
    assert total and page.locator(".card").count() == total
    page.select_option("#furniture-filter", "placeHere")
    assert page.locator('[data-id="f2048"]').count() == 0
    center_place("f192")
    assert plan()["items"][0]["id"] == "f192"
    page.click("#undo")
    page.select_option("#furniture-filter", "beds")
    page.click('[data-id="f2048"]')
    page.click('dialog [data-room="house"]')
    page.wait_for_selector('[data-id="f2048"].chosen')
    page.locator("canvas").click()
    assert plan()["rooms"]["house"]["items"][0]["id"] == "f2048"
    enter("cellar")
    center_place("b163")
    assert len(plan()["rooms"]["cellar"]["items"]) == 1
    enter("glass")
    assert page.locator('[data-id="Barn"]').count() == 0
    page.click("#cat2")
    center_place("c427")
    assert plan()["rooms"]["glass"]["items"][0]["id"] == "c427"
    enter("cellar")
    page.click("#undo")
    assert not plan()["rooms"]["cellar"]["items"]
    page.click("#redo")
    assert len(plan()["rooms"]["cellar"]["items"]) == 1
    assert len(plan()["rooms"]["glass"]["items"]) == 1
    assert not plan()["items"]
    page.click("#export")
    with page.expect_download() as downloading:
        page.click("#json")
    data = json.loads(downloading.value.path().read_text(encoding="utf-8"))
    assert data == plan()
    page.set_input_files("#file", downloading.value.path())
    page.wait_for_function("() => document.querySelector('#location select').value === ''")
    enter("glass")
    page.click("#export")
    with page.expect_download() as downloading:
        page.click("#png")
    png = downloading.value.path().read_bytes()
    assert int.from_bytes(png[16:20], "big") == 20 * 16 * 4
    page.reload()
    page.wait_for_selector(".card")
    assert plan() == data
    data["items"] = [{"id":"Shed","x":x,"y":25} for x in (20, 45)]
    page.set_input_files("#file", {"name":"rooms.json","mimeType":"application/json",
                                  "buffer":json.dumps(data).encode()})
    page.wait_for_function("() => JSON.parse(localStorage['farm-plan']).items.length === 2")
    first, second = [building["roomId"] for building in plan()["items"]]
    assert first != second
    enter(first)
    center_place("b163")
    enter(second)
    assert len(plan()["rooms"][first]["items"]) == 1
    assert not plan()["rooms"][second]["items"]
    enter("")
    for width in [320,375,487,760,768,980,1100,1440]:
        page.set_viewport_size({"width":width,"height":780})
        page.wait_for_timeout(120)
        assert page.evaluate("""() => {
          const boxes = ['#open','#tools','#location','#season','#zoom','#coords']
            .map(s => document.querySelector(s).getBoundingClientRect()).filter(r=>r.width);
          return boxes.every((a,i)=>a.left>=0 && a.right<=innerWidth &&
            boxes.slice(i+1).every(b=>a.right<=b.left || b.right<=a.left ||
              a.bottom<=b.top || b.bottom<=a.top));
        }"""), width
    assert not errors, errors
    print("Room editing, undo, export, reload and responsive controls OK")
    browser.close()
