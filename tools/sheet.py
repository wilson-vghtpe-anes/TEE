"""Contact sheet of every view: ultrasound and colour-coded anatomy side by side.

usage: python tools/sheet.py OUT_DIR [--phase 0.8] [--per 8] [view keys...]
"""
import base64, json, pathlib, sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
args = sys.argv[1:]
out = pathlib.Path(args.pop(0)); out.mkdir(parents=True, exist_ok=True)
phase, per = 0.8, 8
keys = []
while args:
    a = args.pop(0)
    if a == "--phase": phase = float(args.pop(0))
    elif a == "--per": per = int(args.pop(0))
    else: keys.append(a)

DEPTH = {"MEAVLAX": 9, "MEAVSAX": 8, "MEAscSAX": 10, "MEAscLAX": 10, "DescSAX": 7, "DescLAX": 7, "ArchLAX": 9, "ArchSAX": 12,
         "MERPV": 10, "MERLPV": 10, "MELAA": 8, "MEMBTV": 13, "MEBicaval": 10, "TGRVBasal": 12, "TGMid": 13, "TGBasal": 13, "TGApical": 12}

with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", headless=True, args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    pg = b.new_page(viewport={"width": 1500, "height": 900})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto((ROOT / "index.html").as_uri() + "#test")
    pg.wait_for_function("window.TEE_READY===true||document.getElementById('err').textContent.length>0", timeout=120000)
    if pg.inner_text("#err"):
        print(pg.inner_text("#err")[:2000]); sys.exit(1)
    pg.add_style_tag(content=".pane-tools{display:none!important}")
    presets = pg.evaluate("TEE.PRESETS")
    use = keys or list(presets)
    cells = []
    for k in use:
        dep = DEPTH.get(k, 15)
        lab = pg.evaluate("""([k,ph,dep])=>{const b=TEE.show(TEE.PRESETS[k],{phase:ph,labels:true,anat:false,depth:dep});return b.filter(x=>x.area>.25).map(x=>`${x.name}(${x.x.toFixed(1)},${x.y.toFixed(1)})`).join(' ')}""", [k, phase, dep])
        pg.wait_for_timeout(30)
        a = base64.b64encode(pg.locator("#paneUS").screenshot()).decode()
        pg.evaluate("""([ph])=>{TEE.show({}, {phase:ph,anat:true})}""", [phase])
        pg.wait_for_timeout(30)
        c = base64.b64encode(pg.locator("#paneUS").screenshot()).decode()
        cells.append((k, a, c, presets[k]))
        print(k, presets[k], lab)
    for i in range(0, len(cells), per):
        html = "<body style='margin:0;background:#222;color:#fff;font:13px sans-serif;display:grid;grid-template-columns:repeat(%d,1fr);gap:4px;padding:4px'>" % (per // 2)
        for k, a, c, pr in cells[i:i + per]:
            html += f"<div><div>{k} d{pr['d']} rot{pr['rot']} ap{pr['ap']} lr{pr['lr']} om{pr['om']}</div><div style='display:flex'><img style='width:50%' src='data:image/png;base64,{a}'><img style='width:50%' src='data:image/png;base64,{c}'></div></div>"
        q = b.new_page(viewport={"width": 2000, "height": 900})
        q.set_content(html); q.wait_for_timeout(200)
        q.screenshot(path=str(out / f"sheet{i // per}.png"), full_page=True); q.close()
    if errs: print("ERR", errs[:5])
    b.close()
