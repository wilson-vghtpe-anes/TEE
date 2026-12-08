"""Render views headlessly and report the labelled regions in each.

usage: python tools/shot.py OUT_DIR [view keys...]
With no keys, every preset in index.html is rendered.
"""
import json, pathlib, sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
keys = sys.argv[2:]

with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", headless=True, args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    pg = b.new_page(viewport={"width": 1400, "height": 860})
    errs = []
    pg.on("console", lambda m: errs.append(m.text) if m.type in ("error", "warning") else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto((ROOT / "index.html").as_uri() + "#test")
    try:
        pg.wait_for_function("window.TEE_READY===true", timeout=120000)
    except Exception:
        print("BOOT FAILED"); print("\n".join(errs[:20])); print(pg.inner_text("#err")[:3000]); sys.exit(1)
    presets = pg.evaluate("TEE.PRESETS")
    for k in (keys or list(presets)):
        res = pg.evaluate("""([k])=>{const p=TEE.PRESETS[k];const b=TEE.show(p,{phase:.8,labels:true});return b.map(x=>({n:x.name,x:+x.x.toFixed(1),y:+x.y.toFixed(1),a:+x.area.toFixed(1)}))}""", [k])
        pg.wait_for_timeout(50)
        pg.locator("#stage").screenshot(path=str(out / f"{k}.png"))
        print(k, presets[k], json.dumps(res, ensure_ascii=False))
    if errs:
        print("CONSOLE:", errs[:10])
    b.close()
