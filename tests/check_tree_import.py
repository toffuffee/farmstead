"""Verify that winter stump flags do not hide young mushroom trees."""
import os
from playwright.sync_api import sync_playwright


def tree(x, growth, stump):
    return f"""<item>
      <key><Vector2><X>{x}</X><Y>32</Y></Vector2></key>
      <value><TerrainFeature xsi:type="Tree">
        <treeType>7</treeType><growthStage>{growth}</growthStage>
        <stump>{str(stump).lower()}</stump>
      </TerrainFeature></value>
    </item>"""


trees = "".join(tree(30 + stage, stage, True) for stage in range(6))
trees += tree(36, 15, True) + tree(37, 15, False)
save = f"""<SaveGame xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <player><farmName>WinterTest</farmName></player>
  <currentSeason>winter</currentSeason>
  <locations><GameLocation><name>Farm</name>
    <terrainFeatures>{trees}</terrainFeatures>
  </GameLocation></locations>
</SaveGame>"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=pw.chromium.executable_path)
    page = browser.new_page()
    page.goto(os.getenv("FARMSTEAD_URL", "http://127.0.0.1:5177/en/"))
    page.wait_for_selector("#boot", state="detached")
    page.set_input_files("#file", {
        "name": "WinterTest_123", "mimeType": "text/xml", "buffer": save.encode()
    })
    page.wait_for_function("JSON.parse(localStorage['farm-plan']).name === 'WinterTest'")
    items = page.evaluate("JSON.parse(localStorage['farm-plan']).items")
    ids = {o["x"]: o["id"] for o in items if o["y"] == 32}
    expected = ["t7-seed", "t7-sprout", "t7-shoot", "t7-sapling", "t7-sapling",
                "t7-stump", "t7-stump", "t7"]
    assert [ids.get(x) for x in range(30, 38)] == expected, ids
    browser.close()
    print("Winter mushroom tree stages OK")
