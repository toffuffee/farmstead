"""Check delayed floor textures before any pointer events."""
import functools
import http.server
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


dist = Path(__file__).resolve().parents[1] / "dist"
with http.server.ThreadingHTTPServer(
    ("127.0.0.1", 0), functools.partial(Handler, directory=dist)
) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=pw.chromium.executable_path)
    for season in (0, 3):
        page = browser.new_page()
        page.add_init_script(r"""
          localStorage.setItem("farm-plan", JSON.stringify({
            name:"Floor", map:0, mapId:"Farm", season:Number(location.search.slice(1)),
            items:[{id:"o841", x:40, y:32}, {id:"dirt", x:41, y:32},
                   {id:"cPowdermelonSeeds", x:42, y:32}, {id:"dirt", x:43, y:33}]
          }));
          // Simulate dimensions arriving before the PNG pixels.
          const proto = HTMLImageElement.prototype;
          const width = Object.getOwnPropertyDescriptor(proto, "naturalWidth").get;
          const floor = im => /-(tiles|winter)\.png$/.test(im.src);
          Object.defineProperty(proto, "naturalWidth", {get() {
            return width.call(this) || (floor(this) ? 64 : 0);
          }});
          const draw = CanvasRenderingContext2D.prototype.drawImage;
          window.soil = {};
          CanvasRenderingContext2D.prototype.drawImage = function(im, ...args) {
            const result = draw.call(this, im, ...args);
            if (im instanceof Image && floor(im) && args[4] >= 41) {
              window.soil[args[4]] = [args[0], args[1], im.src.endsWith("-winter.png")];
            }
            if (im instanceof Image && floor(im) && im.complete && width.call(im))
              this.canvas.hasFloor = true;
            if (this.canvas.isConnected && im.hasFloor) window.visibleFloor = true;
            return result;
          };
        """)
        pending = []
        page.route("**/*-tiles.png" if not season else "**/*-winter.png", lambda route: pending.append(route))
        page.goto(f"http://127.0.0.1:{server.server_port}/?{season}", wait_until="domcontentloaded")
        page.wait_for_selector("#coords", timeout=5000)
        page.wait_for_timeout(350)
        assert pending, "No floor texture requested"
        for route in pending:
            route.continue_()
        page.wait_for_selector("#boot", state="detached", timeout=6000)
        visible = page.evaluate("window.visibleFloor")
        # Connected soil and crop, then an isolated tile across a diagonal.
        winter = season == 3
        assert page.evaluate("window.soil") == {
            "41": [16, 48, winter], "42": [48, 48, winter], "43": [0, 0, winter]
        }
        page.close()
        if not visible:
            server.shutdown()
            raise AssertionError("Floor missing at first paint")
    browser.close()
    server.shutdown()
    print("Spring and winter floors visible on startup")
