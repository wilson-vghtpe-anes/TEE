"""Check every preset against statements in Hahn et al., JASE 2013 (Table 10 and pp. 931-941).

Each check reads the rendered label channel, so it tests the image a user sees rather than the geometry.
Image coordinates: x = cm to the right of the sector centre line, y = cm from the transducer.
usage: python tools/verify.py
"""
import json, pathlib, re, sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent

# Transducer angle ranges from the guideline text.
ANGLES = {"ME5C": (0, 20), "ME4C": (0, 20), "MEMC": (50, 70), "ME2C": (80, 100), "MELAX": (120, 140), "MEAVLAX": (120, 140),
          "MEAscLAX": (90, 110), "MEAscSAX": (0, 30), "MERPV": (0, 15), "MEAVSAX": (25, 45), "MERVIO": (50, 70), "MEMBTV": (50, 70),
          "MEBicaval": (90, 110), "MERLPV": (90, 110), "MELAA": (90, 110), "TGBasal": (0, 20), "TGMid": (0, 20), "TGApical": (0, 20),
          "TGRVBasal": (0, 20), "TGRVIO": (0, 20), "DTG5C": (0, 20), "TG2C": (90, 110), "TGRVIn": (90, 110), "TGLAX": (120, 140),
          "DescSAX": (0, 10), "DescLAX": (90, 100), "ArchLAX": (0, 10), "ArchSAX": (70, 90)}

def have(*names):
    return lambda L: all(n in L for n in names), "shows " + ", ".join(names)
def lacks(*names):
    return lambda L: not any(n in L for n in names), "does not show " + ", ".join(names)
def left_of(a, b):
    return lambda L: a in L and b in L and L[a]["x"] < L[b]["x"], f"{a} left of {b}"
def nearer(a, b):
    return lambda L: a in L and b in L and L[a]["y"] < L[b]["y"], f"{a} nearer the probe than {b}"
def side(a, s):
    return (lambda L: a in L and (L[a]["x"] * s > 0)), f"{a} on the {'right' if s > 0 else 'left'} of the display"

# phase: 0.8 = late diastole; 0.2 = systole
CHECKS = {
    "ME5C": (.8, [have("LA", "RA", "LV", "RV", "LVOT"), left_of("RV", "LV")]),
    "ME4C": (.8, [have("LA", "RA", "LV", "RV"), lacks("LVOT"), left_of("RV", "LV"), left_of("RA", "LA"), nearer("LA", "LV"), nearer("RA", "RV")]),
    "MEMC": (.8, [have("LA", "LV", "ALPM", "AML"), lacks("LVOT", "Asc Ao")]),
    "ME2C": (.8, [have("LA", "LV", "LAA", "CS"), lacks("RV", "RA"), side("LAA", 1), side("CS", -1)]),
    "MELAX": (.8, [have("LA", "LV", "LVOT", "Asc Ao", "CS"), side("LVOT", 1), left_of("LV", "Asc Ao")]),
    "MEAVLAX": (.2, [have("LA", "LVOT", "Asc Ao", "RVOT"), left_of("LVOT", "Asc Ao"), nearer("LA", "RVOT")]),
    "MEAscLAX": (.8, [have("Asc Ao", "RPA"), nearer("RPA", "Asc Ao")]),
    "MEAscSAX": (.8, [have("Asc Ao", "SVC", "RPA", "MPA"), left_of("SVC", "Asc Ao"), nearer("RPA", "Asc Ao")]),
    "MERPV": (.8, [have("RUPV", "SVC", "Asc Ao"), left_of("SVC", "Asc Ao")]),
    "MEAVSAX": (.8, [have("LA", "LCC", "NCC", "RCC"), nearer("LCC", "RCC"), nearer("NCC", "RCC"), left_of("NCC", "LCC")]),
    "MERVIO": (.8, [have("LA", "RA", "RV", "RVOT", "Asc Ao", "MPA"), left_of("RV", "RVOT"), left_of("RA", "LA")]),
    "MEMBTV": (.5, [have("LA", "RA", "TV", "IVC")]),
    "MEBicaval": (.8, [have("LA", "RA", "SVC", "IVC"), left_of("IVC", "SVC"), nearer("LA", "RA")]),
    "MERLPV": (.8, [have("RUPV", "RLPV"), left_of("RLPV", "RUPV")]),
    "MELAA": (.8, [have("LA", "LAA", "LUPV")]),
    "TGBasal": (.2, [have("LV", "AML", "PML"), left_of("AML", "PML")]),
    "TGMid": (.8, [have("LV", "RV", "ALPM", "PMPM"), left_of("RV", "LV"), nearer("PMPM", "ALPM"), nearer("下壁", "前壁")]),
    "TGApical": (.8, [have("LV", "RV"), lacks("ALPM", "PMPM")]),
    "TGRVBasal": (.5, [have("RV", "TV", "RVOT")]),
    "TGRVIO": (.5, [have("RV", "TV", "RVOT", "RA")]),
    "DTG5C": (.2, [have("LV", "LVOT", "Asc Ao", "LA"), nearer("LV", "LVOT"), nearer("LV", "Asc Ao")]),
    "TG2C": (.8, [have("LV", "LA"), left_of("LV", "LA"), nearer("下壁", "前壁")]),
    "TGRVIn": (.5, [have("RV", "RA", "TV"), left_of("RV", "RA")]),
    "TGLAX": (.2, [have("LV", "LVOT", "Asc Ao"), left_of("LV", "Asc Ao")]),
    "DescSAX": (.8, [have("Desc Ao")]),
    "DescLAX": (.8, [have("Desc Ao")]),
    "ArchLAX": (.8, [have("Arch")]),
    "ArchSAX": (.8, [have("Arch", "MPA")]),
}

DEPTH = {"ArchSAX": 14, "DescSAX": 8, "DescLAX": 8}

html = (ROOT / "index.html").read_text(encoding="utf-8")
fails = total = 0
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", headless=True, args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    pg = b.new_page(viewport={"width": 1400, "height": 860})
    pg.goto((ROOT / "index.html").as_uri() + "#test")
    pg.wait_for_function("window.TEE_READY===true||document.getElementById('err').textContent.length>0", timeout=120000)
    if pg.inner_text("#err"):
        print(pg.inner_text("#err")[:2000]); sys.exit(1)
    presets = pg.evaluate("TEE.PRESETS")
    for k, (phase, checks) in CHECKS.items():
        res = pg.evaluate("""([k,ph,dep])=>TEE.show(TEE.PRESETS[k],{phase:ph,depth:dep}).map(x=>({n:x.name,x:x.x,y:x.y,a:x.area}))""", [k, phase, DEPTH.get(k, 16)])
        L = {}
        for r in res:
            if r["a"] < .03: continue
            if r["n"] not in L or r["a"] > L[r["n"]]["a"]:
                L[r["n"]] = r
        bad = []
        lo, hi = ANGLES[k]
        total += 1
        if not lo <= presets[k]["om"] <= hi:
            bad.append(f"angle {presets[k]['om']} outside {lo}-{hi}")
        for fn, desc in checks:
            total += 1
            if not fn(L):
                bad.append(desc)
        fails += len(bad)
        print(("ok  " if not bad else "FAIL"), k.ljust(10), "; ".join(bad), (" <" + " ".join(f"{n}({v['x']:.1f},{v['y']:.1f})" for n, v in L.items()) + ">") if bad else "")
    b.close()
print(f"\n{total - fails}/{total} checks passed")
sys.exit(1 if fails else 0)
