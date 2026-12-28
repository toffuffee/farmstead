"""Exercise placement and layered rendering on a disposable standard farm."""
import os
from playwright.sync_api import sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=pw.chromium.executable_path)
    page = browser.new_page(viewport={"width": 1720, "height": 1180})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
    page.add_init_script("""
      const items = [
        {id:"dirt",x:24,y:23}, {id:"dirt",x:25,y:24}, {id:"dirt",x:28,y:22},
        {id:"cPowdermelonSeeds",x:32,y:23}, {id:"t3",x:38,y:24},
        {id:"t3-sapling",x:41,y:24}, {id:"Pet Bowl",x:44,y:23},
        {id:"o322",x:49,y:22}, {id:"o322",x:49,y:23}, {id:"o322",x:49,y:24},
        {id:"grass",x:49,y:23}, {id:"grass",x:35,y:26}
      ];
      localStorage.setItem("farm-plan", JSON.stringify({
        name:"Placement", map:0, mapId:"Farm", season:3, items
      }));
      const ctx = CanvasRenderingContext2D.prototype, draw = ctx.drawImage;
      window.sprites = new Set();
      window.fenceFrames = 0;
      window.layers = [];
      ctx.drawImage = function(im, ...args) {
        if (this.canvas.isConnected && im instanceof HTMLCanvasElement &&
            im.width === 16 && im.height === 32 && args[0] === 49) {
          window.fenceFrames++;
          window.layers.push("F");
        }
        if (this.canvas.isConnected && im.src?.includes("winter-tuft") && args[0] > 48)
          window.layers.push("G");
        if (this.canvas.isConnected && im.src && im.complete && im.naturalWidth)
          window.sprites.add(im.src.split("/").pop());
        return draw.call(this, im, ...args);
      };
    """)
    page.goto(os.getenv("FARMSTEAD_URL", "http://127.0.0.1:5177/en/"))
    page.wait_for_selector("#boot", state="detached")
    page.click("#fit")
    page.wait_for_function("window.sprites.has('tree-shadow.png')")
    page.wait_for_function("window.fenceFrames >= 3")
    page.wait_for_function("window.layers.join('').includes('FGGFGGF')")

    def coords(x, y):
        return page.evaluate("""([x,y]) => {
          const c = document.querySelector("canvas");
          const m = c.getContext("2d").getTransform(), rect = c.getBoundingClientRect();
          return [rect.x + m.e + (x+.5)*m.a, rect.y + m.f + (y+.5)*m.d];
        }""", [x, y])

    def select(item):
        page.fill("#search", item)
        page.click(f'.card[data-id="{item}"]')

    def positions(item):
        return page.evaluate("""id => JSON.parse(localStorage['farm-plan']).items
          .filter(o => o.id === id).map(o => [o.x, o.y])""", item)

    select("o322")
    page.mouse.click(*coords(35, 26))
    page.mouse.click(*coords(35, 26))
    assert positions("o322").count([35, 26]) == 1
    page.click("#erase")
    for cell in [[49, 23], [35, 26]]:
        page.mouse.click(*coords(*cell))
        assert cell not in positions("o322") and cell in positions("grass")
    page.click("#undo")
    assert [35, 26] in positions("o322") and [35, 26] in positions("grass")
    select("o710")
    page.mouse.click(*coords(25, 30))
    assert positions("o710") == []
    page.mouse.click(*coords(40, 51))
    page.mouse.click(*coords(40, 51))
    assert positions("o710") == [[40, 51]]
    select("Silo")
    page.mouse.click(*coords(31, 22))
    assert positions("Silo") == []
    page.mouse.click(*coords(23, 22))
    assert positions("Silo") == [[23, 22]]
    assert positions("dirt") == [[28, 22]]
    page.wait_for_function("window.sprites.has('building-shadow-3.png')")
    page.click("#select")
    page.mouse.move(*coords(23, 22))
    page.mouse.down()
    page.mouse.move(*coords(27, 22), steps=5)
    page.mouse.up()
    assert positions("Silo") == [[27, 22]]
    assert positions("dirt") == []
    page.click("#undo")
    assert positions("dirt") == [[28, 22]]
    page.click("#undo")
    assert len(positions("dirt")) == 3 and not positions("Silo")
    assert not errors, errors
    browser.close()
    print("Crab pots, construction, moves, undo and shadow assets OK")
