#!/usr/bin/env python3
"""Regenerate src/core/catalog-data.ts + docs/catalog-audit.md.

Facts only (brand/model/VID/PID/kind/family/source) extracted as text from
upstream checkouts in /tmp/up (override with UNIPERI_UPSTREAM):
  perihub (MIT), libratbag (MIT), OpenKey (MIT; incl. its VIA index whose
  board names/IDs are facts from the-via/keyboards), OpenMouse
  mouse-protocol + keyboard-protocol (AGPL - names/IDs facts only),
  HeadsetControl (GPL - names/IDs facts only), OpenRGB (GPL - names/IDs
  facts only; keyboards/mice/headsets/mousemats only), plus curated
  mainstream brand-level entries (public VIDs, pid=0, no invented PIDs).
No upstream code is copied or executed; files are parsed as text.
"""
import collections, glob, json, os, re

UP = os.environ.get("UNIPERI_UPSTREAM", "/tmp/up")
ROOT = os.path.expanduser("~/workspace/projects/uniperi")
OUT = os.path.join(ROOT, "src/core/catalog-data.ts")
AUDIT = os.path.join(ROOT, "docs/catalog-audit.md")

entries = []
seen = set()
seen_exact = set()
stats = collections.OrderedDict()
excluded = collections.defaultdict(list)
dup_names = collections.defaultdict(list)
no_pid = []

def stat(src):
    return stats.setdefault(src, dict(upstream=0, added=0, dup=0, excluded=0, notes=[]))

BRAND_CANON = {
    "asus": "ASUS", "asustek": "ASUS", "ajazz": "AJAZZ", "aula": "AULA",
    "mchose": "MCHOSE", "atk": "ATK", "vgn": "VGN", "rk": "RK",
    "royal kludge": "Royal Kludge", "steelseries": "SteelSeries",
    "coolermaster": "Cooler Master", "cooler master": "Cooler Master",
    "logitech": "Logitech", "razer": "Razer", "corsair": "Corsair",
    "hyperx": "HyperX", "keychron": "Keychron", "wooting": "Wooting",
    "dareu": "Dareu", "roccat": "Roccat", "evga": "EVGA", "msi": "MSI",
    "nzxt": "NZXT", "aoc": "AOC", "sony": "Sony",
    "sinowealth": "SinoWealth", "evision": "EVision", "gigabyte": "Gigabyte",
    "aorus": "Gigabyte AORUS", "lenovo": "Lenovo", "cherry": "Cherry",
    "ducky": "Ducky", "fnatic": "Fnatic", "mountain": "Mountain",
    "alienware": "Alienware", "pulsar": "Pulsar", "lamzu": "Lamzu",
    "wlmouse": "WLMouse", "attack shark": "Attack Shark", "akko": "Akko",
    "monsgeek": "MonsGeek", "nuphy": "NuPhy", "drunkdeer": "DrunkDeer",
    "madlions": "MADLIONS", "leobog": "LEOBOG", "fifine": "FIFINE",
    "8bitdo": "8BitDo", "a4tech": "A4Tech", "endgame gear": "Endgame Gear",
    "g-wolves": "G-Wolves", "gwolves": "G-Wolves", "vaxee": "VAXEE",
    "rawm": "RAWM", "inphic": "INPHIC", "hecate": "HECATE",
    "gravastar": "GravaStar", "redragon": "Redragon", "glorious": "Glorious",
    "finalmouse": "Finalmouse", "ninjutso": "Ninjutso", "rapoo": "Rapoo",
    "xiaomi": "Xiaomi", "microsoft": "Microsoft", "thermaltake": "Thermaltake",
    "turtle beach": "Turtle Beach", "dark project": "Dark Project",
    "g.skill": "G.Skill", "wuque": "Wuque Studio", "wuque studio": "Wuque Studio",
}
def canon_brand(b):
    b = re.sub(r"\s+", " ", (b or "").strip().strip("'\""))
    return BRAND_CANON.get(b.lower(), b)

def clean_model(m):
    m = re.sub(r"\s+", " ", (m or "").strip().strip("'\"`")).strip(" ,;")
    return m.replace("\\'", "'").replace('\\"', '"')

def norm_key(s):
    return re.sub(r"[^a-z0-9]+", "", s.lower())

def model_key(brand, model):
    m = re.sub(r"\([^)]*\)", " ", model.lower())
    words = re.findall(r"[a-z0-9]+", m)
    brand_words = set(re.findall(r"[a-z0-9]+", brand.lower()))
    generic = {"gaming", "keyboard", "mouse", "usb", "the"}
    words = [w for w in words if w not in brand_words and w not in generic]
    return "".join(words) or norm_key(model)

def add(brand, model, vid, pid, kind, family, source):
    brand, model = canon_brand(brand), clean_model(model)
    st = stat(source)
    st["upstream"] += 1
    if not brand or not model or len(model) > 110:
        st["excluded"] += 1
        excluded[(source, "unusable model name in upstream listing")].append(f"{brand} {model} {vid:04x}:{pid:04x}")
        return False
    if kind not in ("mouse", "keyboard", "headset"):
        kind = "unknown"
    if vid == 0 and pid != 0:
        model = f"{model} (PID {pid:04x}, VID not published upstream)"
        pid = 0
    key = (vid, pid, model_key(brand, model)) if pid else (brand.lower(), norm_key(model), vid, 0)
    exact = (vid, pid, norm_key(model)) if pid else None
    if key in seen or (exact and exact in seen_exact):
        st["dup"] += 1
        dup_names[source].append(f"{brand} {model} ({vid:04x}:{pid:04x})")
        return False
    seen.add(key)
    if exact:
        seen_exact.add(exact)
    entries.append([brand, model, vid, pid, kind, family, source])
    st["added"] += 1
    if pid == 0:
        no_pid.append(f"{brand} {model} [{source}]")
    return True

def exclude(source, reason, name):
    stat(source)["upstream"] += 1
    stat(source)["excluded"] += 1
    excluded[(source, reason)].append(name)

def read(path):
    with open(path, errors="ignore") as f:
        return f.read()

# ---------------------------------------------------------------- PeriHub
def do_perihub():
    devs = json.load(open(f"{UP}/perihub/site/devices.json"))["devices"]
    stat("perihub")["notes"].append(
        f"{len(devs)} devices, {sum(len(d.get('usb_ids') or []) for d in devs)} usb_ids; "
        "kind=receiver rows are stored as kind=unknown.")
    for d in devs:
        kind = d["kind"] if d["kind"] in ("mouse", "keyboard", "headset") else "unknown"
        ids = d.get("usb_ids") or []
        if not ids:
            vid = 0x046d if d["brand"] == "Logitech" else 0
            add(d["brand"], d["name"] + " (no USB ID published upstream)", vid, 0, kind, d["family"], "perihub")
        for uid in ids:
            v, p = uid.split(":")
            add(d["brand"], d["name"], int(v, 16), int(p, 16), kind, d["family"], "perihub")

# ---------------------------------------------------------------- libratbag
def do_libratbag():
    files = sorted(glob.glob(f"{UP}/libratbag/data/devices/*.device"))
    stat("libratbag")["notes"].append(f"{len(files)} .device files; every usb:/bluetooth: DeviceMatch identity is a row.")
    for f in files:
        t = read(f)
        name = re.search(r"^Name=(.+)$", t, re.M).group(1).strip()
        drv_m = re.search(r"^Driver=(.+)$", t, re.M)
        drv = drv_m.group(1).strip() if drv_m else "libratbag"
        typ_m = re.search(r"^DeviceType=(.+)$", t, re.M)
        typ = typ_m.group(1).strip() if typ_m else "mouse"
        kind = typ if typ in ("mouse", "keyboard", "headset") else "unknown"
        if "G935" in name:
            kind = "headset"
        base = os.path.basename(f)[:-7]
        brand = {"logitech": "Logitech", "asus": "ASUS", "steelseries": "SteelSeries",
                 "roccat": "Roccat", "glorious": "Glorious", "sinowealth": "SinoWealth",
                 "marsgaming": "Mars Gaming", "etekcity": "Etekcity", "gskill": "G.Skill",
                 "nubwo": "Nubwo", "openinput": "openinput"}.get(base.split("-")[0], name.split()[0])
        model = name
        if brand == "Logitech" and not name.lower().startswith("logitech"):
            model = "Logitech " + name
        matches = []
        for line in re.findall(r"^DeviceMatch=(.+)$", t, re.M):
            matches += [m.strip() for m in line.split(";") if m.strip()]
        if not matches:
            add(brand, model + " (no USB ID published upstream)", 0, 0, kind, drv, "libratbag")
        for m in matches:
            mm = re.match(r"(usb|bluetooth):([0-9a-fA-F]{4}):([0-9a-fA-F]{4})", m)
            if not mm:
                exclude("libratbag", "non-USB/Bluetooth DeviceMatch", f"{name} {m}")
                continue
            suffix = " (Bluetooth)" if mm.group(1) == "bluetooth" else ""
            add(brand, model + suffix, int(mm.group(2), 16), int(mm.group(3), 16), kind, drv, "libratbag")

# ---------------------------------------------------------------- OpenKey
def ts_array_block(t, name):
    i = t.find(f"const {name}")
    if i < 0:
        return ""
    j = t.find("= [", i)
    if j < 0:
        return ""
    depth, k = 0, j + 2
    while k < len(t):
        if t[k] == "[":
            depth += 1
        elif t[k] == "]":
            depth -= 1
            if depth == 0:
                return t[j + 3:k]
        k += 1
    return ""

def ts_rows(block):
    """Top-level [..] tuple rows inside an array block, as raw strings."""
    rows, depth, start = [], 0, None
    in_s = None
    for i, ch in enumerate(block):
        if in_s:
            if ch == in_s and block[i - 1] != "\\":
                in_s = None
            continue
        if ch in "'\"`":
            in_s = ch
        elif ch == "[":
            if depth == 0:
                start = i
            depth += 1
        elif ch == "]":
            depth -= 1
            if depth == 0 and start is not None:
                rows.append(block[start + 1:i])
    return rows

def row_fields(row):
    """Split a tuple row on top-level commas; return list of raw fields."""
    out, depth, in_s, cur = [], 0, None, ""
    for i, ch in enumerate(row):
        if in_s:
            cur += ch
            if ch == in_s and row[i - 1] != "\\":
                in_s = None
            continue
        if ch in "'\"`":
            in_s = ch; cur += ch
        elif ch in "[{(":
            depth += 1; cur += ch
        elif ch in "]})":
            depth -= 1; cur += ch
        elif ch == "," and depth == 0:
            out.append(cur.strip()); cur = ""
        else:
            cur += ch
    if cur.strip():
        out.append(cur.strip())
    return out

def fnum(s):
    s = (s or "").strip()
    m = re.fullmatch(r"0x[0-9a-fA-F]+", s)
    if m:
        return int(s, 16)
    if re.fullmatch(r"\d+", s):
        return int(s)
    return None

def fstr(s):
    s = (s or "").strip()
    m = re.fullmatch(r"'((?:[^'\\]|\\.)*)'|\"((?:[^\"\\]|\\.)*)\"", s, re.S)
    return (m.group(1) if m.group(1) is not None else m.group(2)) if m else None

def do_openkey():
    src = "openkey"
    t = read(f"{UP}/OpenKey/packages/devices/src/catalog.ts")
    # Tuple arrays in catalog.ts; brand/VID/family from their CATALOG spread.
    # spec: (brand, vid, family, layout) layout: pm=pid,model  vpm=vid,pid,model
    #       vpbm=vid,pid,brand,model  vp=vid,pid (unnamed)
    specs = {
        "DAREU_TG": ("Dareu", 0x260d, "dareu-tg", "pm"),
        "CORSAIR_CUE": ("Corsair", 0x1b1c, "corsair-cue", "pm"),
        "CORSAIR_BRAGI": ("Corsair", 0x1b1c, "corsair-bragi", "pm"),
        "ASUS_ROG": ("ASUS", 0x0b05, "asus-rog", "pm"),
        "DRUNKDEER": ("DrunkDeer", None, "drunkdeer", "vpm"),
        "NUPHY_HE": ("NuPhy", 0x19f5, "drunkdeer", "pm"),
        "ROYUAN_WEB_BOARDS": (None, None, "royuan", "vpbm"),
        "CHERRY": ("Cherry", 0x046a, "cherry-rgb", "pm"),
        "ROCCAT_VULCAN": (None, None, "roccat-vulcan", "vpbm"),
        "FNATIC_STREAK": ("Fnatic", 0x2f0e, "fnatic-streak", "pm"),
        "MOUNTAIN_EVEREST": ("Mountain", 0x3282, "mountain-everest", "pm"),
        "RAZER": ("Razer", 0x1532, "razer-chroma", "pm"),
        "WOOTING": ("Wooting", None, "wooting-rgb", "vpm"),
        "EVISION": ("EVision", None, "evision", "vp"),
        "STEELSERIES": ("SteelSeries", 0x1038, "steelseries-apex", "pm"),
        "LOGITECH": ("Logitech", 0x046d, "logitech-hidpp", "pm"),
        "RK_WEB_BOARDS": ("RK", 0x258a, "by-tech", "pm"),
        "AJAZZ_WEB_BOARDS": ("AJAZZ", 0x0c45, "sonix-aa55", "ajazz-web"),
    }
    for arr, (brand, vid, fam, layout) in specs.items():
        for row in ts_rows(ts_array_block(t, arr)):
            fs = row_fields(row)
            if layout == "pm" and len(fs) >= 2 and fnum(fs[0]) is not None and fstr(fs[1]):
                add(brand, fs[1].strip("'\""), vid, fnum(fs[0]), "keyboard", fam, src)
            elif layout == "vpm" and len(fs) >= 3 and fnum(fs[0]) is not None and fstr(fs[2]):
                add(brand, fs[2].strip("'\""), fnum(fs[0]), fnum(fs[1]), "keyboard", fam, src)
            elif layout == "vpbm" and len(fs) >= 4 and fstr(fs[2]) and fstr(fs[3]):
                add(fs[2].strip("'\""), fs[3].strip("'\""), fnum(fs[0]), fnum(fs[1]), "keyboard", fam, src)
            elif layout == "vp" and len(fs) >= 2 and fnum(fs[0]) is not None:
                v, p = fnum(fs[0]), fnum(fs[1])
                add(brand, f"EVision keyboard {v:04X}:{p:04X}", v, p, "keyboard", fam, src)
            elif layout == "ajazz-web" and len(fs) >= 2 and fnum(fs[0]) is not None and fstr(fs[1]):
                pid, pname = fnum(fs[0]), fs[1].strip("'\"")
                if re.search(r"keyboard|gw997", pname, re.I):
                    model = f'Web-driver board 0C45:{pid:04X} ("{pname}")'
                else:
                    model = re.sub(r"^AJAZZ ", "", pname)
                add(brand, model, vid, pid, "keyboard", fam, src)
            else:
                exclude(src, "unparseable catalog tuple", f"{arr} [{row.strip()[:80]}]")
    # Explicit CATALOG objects (literal brand/vendorId/productId/model/family).
    cat = t[t.find("const CATALOG"):]
    for m in re.finditer(r"brand:\s*'([^']+)',\s*\n\s*vendorId:\s*(0x[0-9a-fA-F]+),\s*\n\s*productId:\s*(0x[0-9a-fA-F]+),", cat):
        window = cat[m.start():m.start() + 1600]
        model_m = re.search(r"\n\s*model:\s*'((?:[^'\\]|\\.)*)'", window)
        fam_m = re.search(r"\n\s*family:\s*'([^']+)'", window)
        if not model_m:
            exclude(src, "explicit catalog entry without literal model", m.group(1))
            continue
        model, fam = model_m.group(1), fam_m.group(1) if fam_m else "openkey"
        kind = "mouse" if ("mouse" in fam or "mouse" in model.lower()) else "keyboard"
        add(m.group(1), model, int(m.group(2), 16), int(m.group(3), 16), kind, fam, src)
    # VIA profiles (41 manufacturer QMK/VIA boards).
    for p in json.load(open(f"{UP}/OpenKey/packages/devices/src/via-profiles.json")):
        add(p["brand"], p["model"], p["vendorId"], p["productId"], "keyboard", "qmk-via", src)
    stat(src)["notes"].append("catalog.ts tuple arrays + explicit objects + via-profiles.json + families/*/models.ts + protocol-hints models + devices/*.json.")
    # Protocol-family model tables + hints + device definitions: generic
    # object scan (shared with OpenMouse below), brand/VID inferred per family.
    fam_brand = {"asus-rog": ("ASUS", 0x0b05), "cherry": ("Cherry", 0x046a),
                 "corsair": ("Corsair", 0x1b1c), "dareu-tg": ("Dareu", 0x260d),
                 "razer": ("Razer", 0x1532), "roccat-vulcan": ("Roccat", 0x1e7d),
                 "rk-classic": ("RK", None), "hub-aa55": ("AJAZZ", None),
                 "drunkdeer": ("DrunkDeer", None), "by-tech": (None, 0x258a),
                 "by-tech-v3": (None, 0x372e)}
    for f in sorted(glob.glob(f"{UP}/OpenKey/packages/protocols/src/families/*/models.ts")):
        fam = f.split("/families/")[1].split("/")[0]
        brand, vid = fam_brand.get(fam, (fam.replace("-", " ").title(), None))
        scan_ts_objects(f, src, "keyboard", fam, brand, vid)
    scan_ts_objects(f"{UP}/OpenKey/packages/devices/src/protocol-hints.ts",
                    src, "keyboard", "openkey-hints", None, None, hints_only=True)
    for f in sorted(glob.glob(f"{UP}/OpenKey/devices/*.json")):
        if f.endswith("device.schema.json"):
            continue
        d = json.load(open(f))
        model = d.get("model", os.path.basename(f))
        brand = model.split()[0]
        vids = [int(x, 16) for x in d.get("vendorIds") or []]
        pids = [int(x, 16) for x in d.get("productIds") or []]
        fam = d.get("protocolFamily") or "openkey"
        if vids and pids:
            for v in vids:
                for p in pids:
                    add(brand, model, v, p, "keyboard", fam, src)
        else:
            add(brand, model + " (no USB ID published upstream)", vids[0] if vids else 0, 0, "keyboard", fam, src)
    # Remaining protocol-family files (constants/protocol/driver tables).
    fam_brand2 = {"alienware-rgb": ("Alienware", 0x187c), "madlions": ("MADLIONS", 0x373b),
                  "gmk87": ("Zuoya", 0x320f), "fnatic-streak": ("Fnatic", 0x2f0e),
                  "mountain": ("Mountain", 0x3282), "wooting": ("Wooting", None),
                  "evision": ("EVision", None), "royuan": (None, None),
                  "aj179-mouse": ("AJAZZ", None), "yjx-mouse": ("AJAZZ", None),
                  "aula-receiver": ("AULA", None), "logitech-gled": ("Logitech", 0x046d),
                  "logitech-hidpp": ("Logitech", 0x046d)}
    for f in sorted(glob.glob(f"{UP}/OpenKey/packages/protocols/src/families/*/*.ts")):
        if any(x in f for x in ("simulator", ".test.", "/models.ts", "example", "common")):
            continue
        fam = f.split("/families/")[1].split("/")[0]
        brand, vid = fam_brand2.get(fam, fam_brand.get(fam, (None, None)))
        if os.path.basename(f) == "steelseries.ts":
            brand, vid = "SteelSeries", 0x1038
        kind = "mouse" if "mouse" in fam else "keyboard"
        scan_ts_objects(f, src, kind, fam, brand, vid)
    # Model guide: popular models by name; vendor-only / nothing-to-configure
    # entries are explicitly not supported upstream and are excluded below.
    guide = read(f"{UP}/OpenKey/packages/devices/src/guide.ts")
    guide = guide[guide.find("export const MODEL_GUIDE"):]
    starts = [m.start() for m in re.finditer(r"\n  \{\n    brand: '", guide)]
    for i, s in enumerate(starts):
        block = guide[s:starts[i + 1] if i + 1 < len(starts) else len(guide)]
        bm = re.search(r"brand: '([^']+)'", block)
        mm = re.search(r"\n    model: '((?:[^'\\]|\\.)*)'", block)
        lm = re.search(r"\n    level: '([^']+)'", block)
        if not bm or not mm:
            continue
        brand, model = bm.group(1), mm.group(1)
        level = lm.group(1) if lm else ""
        if level in ("vendor-only", "nothing-to-configure"):
            exclude(src, f"listed in OpenKey model guide as {level} (not supported upstream)",
                    f"{brand} {model}")
            continue
        adapters = re.search(r"adapters: \[([^\]]*)\]", block)
        fam = "openkey-guide"
        if adapters:
            first = re.search(r"'([^']+)'", adapters.group(1))
            if first:
                fam = first.group(1)
        ids = sorted(set(re.findall(r"'([0-9A-Fa-f]{4}):([0-9A-Fa-f]{4})'", block)))
        kind = "mouse" if "mouse" in model.lower() else "keyboard"
        if ids:
            for v, pid in ids:
                add(brand, model, int(v, 16), int(pid, 16), kind, fam, src)
        else:
            add(brand, model + " (no USB ID published upstream)", 0, 0, kind, fam, src)
    stat(src)["notes"].append("Plus model guide (guide.ts): supported levels included, vendor-only/nothing-to-configure excluded and listed.")
    # VIA index: every board with a VIA definition (facts from the-via/keyboards).
    via = json.load(open(f"{UP}/OpenKey/packages/devices/src/via-index.json"))
    stat("openkey-via")["notes"].append(
        f"{len(via['boards'])} boards from OpenKey via-index.json ({via.get('source')}); "
        "brand is the upstream vendor folder name.")
    for uid, name, vendor in via["boards"]:
        v, p = uid.split(":")
        brand = canon_brand(vendor.replace("-", " ").title())
        if int(p, 16) == 0:
            name = name + " (no USB PID in VIA index)"
        add(brand, name, int(v, 16), int(p, 16), "keyboard", "qmk-via", "openkey-via")

# ------------------------------------------------- generic TS object scan
GENERIC_NAMES = {"usb", "hid", "keyboard", "mouse", "receiver", "dongle",
                 "wireless", "bluetooth", "gaming", "device", "unknown",
                 "usb keyboard", "usb mouse", "gaming keyboard", "gaming mouse"}
def plausible_model(m):
    if not m or len(m) < 2 or len(m) > 90:
        return False
    low = m.lower()
    if low in GENERIC_NAMES or "${" in m or "://" in m:
        return False
    if any(k in low for k in ("usage page", "usagepage", "report id", "interface",
                              "vendor id", "product id", "todo", "fixme",
                              "documented", "has its own", "family's", "changed from",
                              "matched by", "shows the", "product string")):
        return False
    return True

def ts_consts(text):
    out = {}
    for name, val in re.findall(r"(?:export\s+)?const\s+([A-Z][A-Z0-9_]*)\s*(?::[^=]+)?=\s*(0x[0-9a-fA-F]+)\s*;", text):
        out.setdefault(name, set()).add(int(val, 16))
    return {k: next(iter(v)) for k, v in out.items() if len(v) == 1}

def resolve_num(raw, consts):
    raw = (raw or "").strip()
    if re.fullmatch(r"0x[0-9a-fA-F]+", raw):
        return int(raw, 16)
    if re.fullmatch(r"\d+", raw):
        return int(raw)
    return consts.get(raw)

def object_chunks(t):
    """Balanced {...} substrings (strings/comments respected), size-capped."""
    stack, in_s, i, n = [], None, 0, len(t)
    while i < n:
        ch = t[i]
        if in_s:
            if ch == "\\":
                i += 2; continue
            if ch == in_s:
                in_s = None
        elif ch in "'\"`":
            in_s = ch
        elif ch == "/" and i + 1 < n and t[i + 1] == "/":
            j = t.find("\n", i); i = n if j < 0 else j
        elif ch == "/" and i + 1 < n and t[i + 1] == "*":
            j = t.find("*/", i); i = n if j < 0 else j + 1
        elif ch == "{":
            stack.append(i)
        elif ch == "}":
            if stack:
                s = stack.pop()
                if i - s < 2500:
                    yield t[s:i + 1]
        i += 1

FIELD_STR = r"(?:'((?:[^'\\]|\\.)*)'|\"((?:[^\"\\]|\\.)*)\")"
def field_str(obj, names):
    for nm in names:
        m = re.search(rf"(?<![\w.]){nm}\s*:\s*{FIELD_STR}", obj)
        if m:
            return m.group(1) if m.group(1) is not None else m.group(2)
    return None

def field_num(obj, names, consts):
    for nm in names:
        m = re.search(rf"(?<![\w.]){nm}\s*:\s*(0x[0-9a-fA-F]+|\d+|[A-Z][A-Z0-9_]*)", obj)
        if m:
            v = resolve_num(m.group(1), consts)
            if v is not None:
                return v
    return None

def field_num_list(obj, names, consts):
    for nm in names:
        m = re.search(rf"(?<![\w.]){nm}\s*:\s*\[([^\]]*)\]", obj, re.S)
        if m:
            vals = []
            for tok in re.findall(r"0x[0-9a-fA-F]+|\b\d+\b|[A-Z][A-Z0-9_]{2,}", m.group(1)):
                v = resolve_num(tok, consts)
                if v is not None and v <= 0xFFFF:
                    vals.append(v)
            if vals:
                return vals
    return []

def scan_ts_objects(path, source, kind, family, default_brand, default_vid,
                    consts=None, hints_only=False, add_now=True):
    """Extract device rows from TS object literals in one file.
    Returns list of row dicts; adds them immediately unless add_now=False."""
    t = read(path)
    local = dict(consts or {})
    local.update(ts_consts(t))
    file_vids = {v for k, v in local.items()
                 if re.search(r"(VENDOR_ID|_VID)$", k) and k in ts_consts(t)}
    rows = []
    for obj in object_chunks(t):
        if ": number" in obj or ": string" in obj or "=>" in obj:
            continue
        if not re.search(r"(?<![\w.])(vendorId|productId|productIds|vid|pid)\s*:", obj):
            continue
        pids = field_num_list(obj, ["productIds"], local)
        pid = field_num(obj, ["productId", "pid"], local)
        if pid is not None and pid not in pids:
            pids.append(pid)
        vids = field_num_list(obj, ["vendorIds"], local)
        vid = field_num(obj, ["vendorId", "vid"], local)
        if vid is not None and vid not in vids:
            vids.append(vid)
        if not pids or any(p > 0xFFFF for p in pids):
            continue
        model = field_str(obj, ["model", "name", "label", "displayName", "productName"])
        brand = field_str(obj, ["brand"]) or default_brand
        if not vids:
            if len(file_vids) == 1:
                vids = list(file_vids)
            elif default_vid:
                vids = [default_vid]
            else:
                vids = [0]
        if not brand and model:
            brand = model.split()[0]
        if not brand:
            continue
        k = kind
        if model and "keyboard" in model.lower():
            k = "keyboard"
        elif model and re.search(r"headset|headphone|earbuds", model, re.I):
            k = "headset"
        for v in vids[:4]:
            for p in pids[:12]:
                if plausible_model(model):
                    rows.append(dict(brand=brand, model=model, vid=v, pid=p,
                                     kind=k, family=family, source=source, named=True))
                elif not hints_only and v and p:
                    rows.append(dict(brand=brand, model=None, vid=v, pid=p,
                                     kind=k, family=family, source=source, named=False))
    if add_now:
        for r in rows:
            if r["named"]:
                add(r["brand"], r["model"], r["vid"], r["pid"], r["kind"], r["family"], r["source"])
    return rows

# ---------------------------------------------------------------- OpenMouse
DIR_BRAND = {
    "8bitdo": "8BitDo", "a4tech": "A4Tech", "ajazz": "AJAZZ", "amkette": "Amkette",
    "angry-miao": "Angry Miao", "arbiter": "Arbiter", "asus": "ASUS", "atk": "ATK",
    "attackshark": "Attack Shark", "aula": "AULA", "bitmouse": "BitMouse",
    "bloody": "Bloody", "bytech": "BY Tech", "compx": "CompX",
    "coolermaster": "Cooler Master", "corsair": "Corsair", "dareu": "Dareu",
    "delux": "Delux", "endgame": "Endgame Gear", "endgame-gear": "Endgame Gear",
    "fallen": "Fallen", "fantech": "Fantech", "fater": "Fater",
    "finalmouse": "Finalmouse", "gearhub": "GearHub", "glorious": "Glorious",
    "glorious-classic": "Glorious", "glorious-core2": "Glorious",
    "glorious-model-i": "Glorious", "glorious-sinowealth": "Glorious",
    "gravastar": "GravaStar", "gwolves": "G-Wolves", "hecate": "HECATE",
    "hitscan": "Hitscan", "holtek": "Holtek", "huawei": "Huawei",
    "hyperx": "HyperX", "incott": "Incott", "inphic": "INPHIC", "instant": "Instant",
    "keychron": "Keychron", "kmart": "Kmart", "kochi": "Kochi", "ksnake": "K-snake",
    "lamzu": "Lamzu", "lamzu-atlantis": "Lamzu", "leobog": "LEOBOG",
    "logitech": "Logitech", "mchose": "MCHOSE", "microsoft": "Microsoft",
    "moddo": "moddo", "motospeed": "Motospeed", "ninjutso": "Ninjutso",
    "noir": "Noir", "orbital": "Orbital", "pulsar": "Pulsar", "rapoo": "Rapoo",
    "rawm": "RAWM", "razer": "Razer", "redgear": "Redgear", "redragon": "Redragon",
    "roccat": "Roccat", "royal-kludge": "Royal Kludge", "ryunix": "Ryunix",
    "scyrox": "Scyrox", "sinowealth": "SinoWealth", "sinowealth-520": "SinoWealth",
    "steelseries": "SteelSeries", "teevolution": "Teevolution",
    "thermaltake": "Thermaltake", "utechsmart": "UtechSmart", "valkyrie": "Valkyrie",
    "vaxee": "VAXEE", "vgn": "VGN", "via": "VIA/QMK", "vortexseries": "VortexSeries",
    "wallhack": "WALLHACK", "wlmouse": "WLMouse", "wooting": "Wooting",
    "wuque": "Wuque Studio", "xiaomi": "Xiaomi", "zaopin": "Zaopin",
    "zaunkoenig": "Zaunkoenig",
}
def dir_brand(d):
    return DIR_BRAND.get(d, d.replace("-", " ").title())

def repo_files(repo):
    out = []
    for f in sorted(glob.glob(f"{UP}/{repo}/src/**/*.ts", recursive=True)):
        if any(x in f for x in (".test.", "/fixtures/", "__fixtures__", ".d.ts", "simulator", "mock")):
            continue
        out.append(f)
    return out

def file_dir(repo, f):
    parts = f.split(f"{repo}/src/")[1].split("/")
    if len(parts) == 1:
        return None
    if parts[0] == "drivers":
        return parts[1] if len(parts) > 2 else None
    return parts[0]

def do_openmouse(repo, source, kind):
    files = repo_files(repo)
    # repo-wide unambiguous constants
    const_sets = collections.defaultdict(set)
    texts = {}
    for f in files:
        texts[f] = read(f)
        for k, v in ts_consts(texts[f]).items():
            const_sets[k].add(v)
    consts = {k: next(iter(v)) for k, v in const_sets.items() if len(v) == 1}
    # vendor id per brand dir (from *_VENDOR_ID/*_VID constants in its files)
    dir_vids = collections.defaultdict(collections.Counter)
    for f in files:
        d = file_dir(repo, f)
        if not d:
            continue
        for k, v in ts_consts(texts[f]).items():
            if re.search(r"(VENDOR_ID|_VID)$", k):
                dir_vids[d][v] += 1
    def dir_vid(d):
        return dir_vids[d].most_common(1)[0][0] if d and dir_vids[d] else None

    named, unnamed = [], []
    # stage 1: object literals
    for f in files:
        d = file_dir(repo, f)
        rows = scan_ts_objects(f, source, kind, d or source,
                               dir_brand(d) if d else None, dir_vid(d),
                               consts=consts, add_now=False)
        for r in rows:
            (named if r["named"] else unnamed).append(r)
    # stage 2: tuples / map entries / records with comments
    for f in files:
        d = file_dir(repo, f)
        brand = dir_brand(d) if d else None
        vid0 = dir_vid(d)
        t = texts[f]
        # [0xVID, 0xPID, 'Name'] and [0xPID, 'Name', ...]
        for m in re.finditer(r"\[\s*(0x[0-9a-fA-F]{4})\s*,\s*(0x[0-9a-fA-F]{4})\s*,\s*'([^']{2,80})'", t):
            if plausible_model(m.group(3)):
                named.append(dict(brand=brand or m.group(3).split()[0], model=m.group(3),
                                  vid=int(m.group(1), 16), pid=int(m.group(2), 16),
                                  kind=kind, family=d or source, source=source, named=True))
        for m in re.finditer(r"\[\s*(0x[0-9a-fA-F]{4})\s*,\s*'([^']{2,80})'\s*[,]]", t):
            if vid0 and plausible_model(m.group(2)) and not re.search(r"^(usb|2\.4ghz|bluetooth)$", m.group(2), re.I):
                named.append(dict(brand=brand, model=m.group(2), vid=vid0,
                                  pid=int(m.group(1), 16), kind=kind,
                                  family=d or source, source=source, named=True))
        # [0xPID, { name: 'X' }] / 0xPID: { name: 'X' } / 0xPID: 'X'
        for m in re.finditer(r"(?:\[\s*|(?<![\w.])(?:0x[0-9a-fA-F]{4}\s*:\s*))?(0x[0-9a-fA-F]{4})\s*(?:,|:)\s*\{\s*(?:[^{}]*?)(?:name|model)\s*:\s*'([^']{2,80})'", t):
            if vid0 and plausible_model(m.group(2)):
                named.append(dict(brand=brand, model=m.group(2), vid=vid0,
                                  pid=int(m.group(1), 16), kind=kind,
                                  family=d or source, source=source, named=True))
        # *_PRODUCT_IDS / *_PIDS arrays: commented items are named, rest unnamed
        for m in re.finditer(r"const\s+([A-Z][A-Z0-9_]*(?:PRODUCT_IDS|_PIDS|PRODUCT_ID_SET))\b[^=]*=\s*(?:new Set\(\s*)?\[([^\]]*)\]", t, re.S):
            block = m.group(2)
            commented = {}
            for cm in re.finditer(r"(0x[0-9a-fA-F]{4})\s*,?\s*//\s*([^\n]{3,70})", block):
                commented[int(cm.group(1), 16)] = cm.group(2).strip()
            for cm in re.finditer(r"//\s*([^\n]{3,70})\n\s*(0x[0-9a-fA-F]{4})\b", block):
                commented.setdefault(int(cm.group(2), 16), cm.group(1).strip())
            for tok in re.findall(r"0x[0-9a-fA-F]{4}\b", block):
                pid = int(tok, 16)
                model = commented.get(pid)
                if vid0 and model and plausible_model(model):
                    named.append(dict(brand=brand, model=model, vid=vid0, pid=pid,
                                      kind=kind, family=d or source, source=source, named=True))
                elif vid0:
                    unnamed.append(dict(brand=brand, model=None, vid=vid0, pid=pid,
                                        kind=kind, family=d or source, source=source, named=False))
        # single *_PRODUCT_ID / *_PID / *_RECEIVER_ID constants with comments
        for m in re.finditer(r"const\s+([A-Z][A-Z0-9_]*?(?:PRODUCT_ID|_PID|RECEIVER_ID|WIRED_ID|DONGLE_ID))\s*(?::[^=]+)?=\s*(0x[0-9a-fA-F]+)\s*;(?:\s*//\s*([^\n]{3,70}))?", t):
            if not vid0 or not brand:
                continue
            pid = int(m.group(2), 16)
            model = (m.group(3) or "").strip()
            if not plausible_model(model):
                words = [w for w in m.group(1).split("_")
                         if w not in ("PRODUCT", "ID", "PID", "RECEIVER", "WIRED", "DONGLE", "USB", "HID")]
                # drop leading brand words
                brand_words = set(re.sub(r"[^A-Z0-9]", "", brand.upper()).split())
                words = [w for w in words if w not in brand_words]
                model = " ".join(w.title() if not any(c.isdigit() for c in w) else w for w in words)
            if plausible_model(model) and norm_key(model) != norm_key(brand):
                named.append(dict(brand=brand, model=model, vid=vid0, pid=pid,
                                  kind=kind, family=d or source, source=source, named=True))
            else:
                unnamed.append(dict(brand=brand, model=None, vid=vid0, pid=pid,
                                    kind=kind, family=d or source, source=source, named=False))
    added_by_brand = collections.Counter()
    for r in named:
        if add(r["brand"], r["model"], r["vid"], r["pid"], r["kind"], r["family"], source):
            added_by_brand[canon_brand(r["brand"]).lower()] += 1
    # stage 3: unnamed identities only if no named row anywhere has that VID/PID
    named_ids = {(e[2], e[3]) for e in entries if e[3]}
    kind_cn = "鼠标" if kind == "mouse" else "键盘"
    for r in unnamed:
        if not r["brand"] or not r["vid"] or not r["pid"]:
            continue
        if (r["vid"], r["pid"]) in named_ids:
            stat(source)["upstream"] += 1
            stat(source)["dup"] += 1
            dup_names[source].append(f"{r['brand']} (unnamed filter identity {r['vid']:04x}:{r['pid']:04x}, named row exists)")
            continue
        named_ids.add((r["vid"], r["pid"]))
        if add(r["brand"], f"{r['brand']} {kind_cn}（OpenMouse 支持，型号未公开 {r['vid']:04x}:{r['pid']:04x}）",
               r["vid"], r["pid"], r["kind"], r["family"], source):
            added_by_brand[canon_brand(r["brand"]).lower()] += 1
    # stage 4: brand dirs with no extracted model at all -> brand-level row
    dirs = set()
    for f in files:
        d = file_dir(repo, f)
        if d and d not in ("drivers",):
            dirs.add(d)
    for d in sorted(dirs):
        if d in ("compx", "sinowealth", "sinowealth-520", "gearhub", "bytech",
                 "via", "holtek", "drivers"):
            continue  # protocol/chip family, not a brand
        brand = dir_brand(d)
        if not any(e[0].lower() == brand.lower() and e[3] for e in entries):
            add(brand, f"{brand} {kind_cn}（OpenMouse 上游支持，型号未公开）",
                dir_vid(d) or 0, 0, kind, d, source)
    stat(source)["notes"].append(
        f"{len(files)} TS files scanned (objects, tuples, maps, PRODUCT_IDS arrays, "
        "VID/PID constants, SUPPORTED filters); unnamed filter identities are "
        "only added when no named row has that VID/PID.")

# ---------------------------------------------------------------- HeadsetControl
def do_headset():
    src = "headsetcontrol"
    # global vendor defines
    gconst = {}
    for f in glob.glob(f"{UP}/HeadsetControl/lib/**/*.hpp", recursive=True) + \
             glob.glob(f"{UP}/HeadsetControl/lib/**/*.h", recursive=True):
        t = read(f)
        for name, val in re.findall(r"#define\s+(VENDOR_\w+|PRODUCT_\w+)\s+(0x[0-9a-fA-F]+)", t):
            gconst[name] = int(val, 16)
        for name, val in re.findall(r"constexpr\s+uint16_t\s+(VENDOR_\w+)\s*=\s*(0x[0-9a-fA-F]+)", t):
            gconst.setdefault(name, int(val, 16))
    # base-class vendor ids (protocol templates / device bases)
    base_vid = {}
    for f in glob.glob(f"{UP}/HeadsetControl/lib/devices/**/*.hpp", recursive=True):
        t = read(f)
        for cls, body in re.findall(r"class\s+(\w+)[^{]*\{(.*?)(?=\nclass\s|\Z)", t, re.S):
            m = re.search(r"getVendorId\(\)[^{]*\{\s*return\s+(0x[0-9a-fA-F]+|VENDOR_\w+)", body)
            if m:
                v = int(m.group(1), 16) if m.group(1).startswith("0x") else gconst.get(m.group(1))
                if v:
                    base_vid[cls] = v
    brand_by_prefix = {"logitech": "Logitech", "steelseries": "SteelSeries",
                       "corsair": "Corsair", "hyperx": "HyperX", "razer": "Razer",
                       "audeze": "Audeze", "sony": "Sony", "lenovo": "Lenovo",
                       "jabra": "Jabra", "roccat": "Roccat", "sennheiser": "Sennheiser",
                       "epos": "EPOS", "plantronics": "Plantronics", "fifine": "FIFINE",
                       "mchose": "MCHOSE", "moondrop": "Moondrop"}
    headers = sorted(glob.glob(f"{UP}/HeadsetControl/lib/devices/*.hpp"))
    stat(src)["notes"].append(f"{len(headers)} device headers; every SUPPORTED_PRODUCT_IDS/PRODUCT_IDS/getProductIds identity is a row (no cap).")
    for f in headers:
        base = os.path.basename(f)[:-4]
        prefix = base.split("_")[0]
        if base == "headsetcontrol_test":
            exclude(src, "test device, not a real peripheral", "HeadsetControl Test device (f00b:a00c)")
            continue
        if prefix not in brand_by_prefix:
            continue  # base/protocol/utility headers, not devices
        t = read(f)
        # split into classes (a header may define two devices)
        class_starts = [(m.start(), m.group(1), m.group(2)) for m in
                        re.finditer(r"class\s+(\w+)\s*:\s*public\s+([\w:]+(?:<[^>]*>)?)", t)]
        if not class_starts:
            class_starts = [(0, base, "")]
        for idx, (pos, cls, parent) in enumerate(class_starts):
            end = class_starts[idx + 1][0] if idx + 1 < len(class_starts) else len(t)
            body = t[pos:end]
            name_m = re.search(r'getDeviceName\(\)[^{]*\{\s*return\s*"([^"]+)"', body, re.S)
            if not name_m:
                continue  # abstract base class in a device header
            dev_name = name_m.group(1)
            # vendor id: own getVendorId, own VENDOR_ const, parent class, prefix default
            vid = None
            m = re.search(r"getVendorId\(\)[^{]*\{\s*return\s+(0x[0-9a-fA-F]+|VENDOR_\w+)", body)
            if m:
                vid = int(m.group(1), 16) if m.group(1).startswith("0x") else gconst.get(m.group(1))
            if vid is None:
                parent_base = re.sub(r"<.*>", "", parent).split("::")[-1]
                vid = base_vid.get(parent_base)
            if vid is None:
                # protocol template parents with known VIDs
                vid = {"SteelSeriesLegacyDevice": 0x1038, "SteelSeriesNovaDevice": 0x1038,
                       "HIDPPDevice": 0x046d, "JabraGNPDevice": 0x0b0e,
                       "PolyProtocol": 0x047f, "SonyINZONEProtocol": 0x054c,
                       "LogitechCenturionProtocol": 0x046d}.get(
                           re.sub(r"<.*>", "", parent).split("::")[-1])
            if vid is None:
                # inherit from a sibling device class in the same header / parent file
                vid = {"mchose": 0x3837, "steelseries": 0x1038, "logitech": 0x046d,
                       "corsair": 0x1b1c, "audeze": 0x3329}.get(prefix, 0)
            # product ids: arrays + literal getProductIds return, with comments
            pids = []  # (pid, comment or None)
            local_const = {k: int(v, 16) for k, v in
                           re.findall(r"constexpr\s+uint16_t\s+(\w+)\s*=\s*(0x[0-9a-fA-F]+)", body)}
            for arr in re.finditer(r"(?:SUPPORTED_PRODUCT_IDS\w*|PRODUCT_IDS\w*|\w+_PRODUCT_IDS)\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}", body, re.S):
                block = arr.group(1)
                for tok in re.finditer(r"(0x[0-9a-fA-F]+|[A-Z][A-Z0-9_]+)\s*,?\s*(?://\s*([^\n]*))?", block):
                    raw = tok.group(1)
                    pid = int(raw, 16) if raw.startswith("0x") else local_const.get(raw) or gconst.get(raw)
                    if pid:
                        pids.append((pid, (tok.group(2) or "").strip() or None))
            for ret in re.finditer(r"getProductIds\(\)[^{]*\{\s*return\s*\{([^}]*)\}", body, re.S):
                if "begin" in ret.group(1):
                    continue
                for tok in re.finditer(r"(0x[0-9a-fA-F]+)\s*,?\s*(?://\s*([^\n]*))?", ret.group(1)):
                    pids.append((int(tok.group(1), 16), (tok.group(2) or "").strip() or None))
            # template-arg PID e.g. JabraGNPDevice<0x08..> is usage, not PID; ignore.
            seen_pids = set()
            uniq = []
            for pid, comment in pids:
                if pid not in seen_pids:
                    seen_pids.add(pid); uniq.append((pid, comment))
            brand = brand_by_prefix[prefix]
            if not uniq:
                add(brand, dev_name + " (no USB ID published upstream)", vid, 0, "headset", "headset", src)
            for pid, comment in uniq:
                model = dev_name
                if comment and plausible_model(comment) and norm_key(comment) not in norm_key(dev_name):
                    model = f"{dev_name} - {comment}" if len(uniq) > 1 else dev_name
                    if len(uniq) > 1 and comment.lower() not in dev_name.lower():
                        model = comment if comment.lower().startswith(brand.lower()) else f"{brand} {comment}"
                add(brand, model, vid, pid, "headset", "headset", src)

# ---------------------------------------------------------------- OpenRGB
RGB_EXCLUDE_CTRL = re.compile(
    r"Motherboard|GPU|DRAM|SMBus|I2C|Laptop|Monitor|Hydro|KrakenController|"
    r"Commander|LightingNode|LEDStrip|LightStrip|Fan|CPUCooler|PCCase|Case|"
    r"PowerSupply|PSU|Desk|Lightbar|KeyLight|StreamDeck|Gamepad|Microphone|"
    r"Speaker|Toypad|Bungee|HeadsetStand|Charging|Dock|AMDWraith|Intel|"
    r"NVIDIA|Sapphire|Zotac|Palit|PNY|Galax|Colorful|Manli|ASRock|Acer|"
    r"Clevo|Framework|Govee|Nanoleaf|Philips|Yeelight|LIFX|Kasa|Elgato|"
    r"Blinky|DreamCheeky|Luxafor|ThingM|Skydimo|DRGB|Nollie|SRGBmods|"
    r"LianLi|ThermaltakeRiing|CorsairICueLink|CorsairVengeance|HyperXDRAM|"
    r"KingstonFury|TForce|PatriotViper(?!Mouse)|Seagate|Arctic|EKController|"
    r"Fractal|Edifier|Klipsch|ViewSonic|Retroid|Valve|SonyGamepad|"
    r"Thrustmaster|GameSir|AMBX|Debug|Laview|JGINYUE|Realtek|Wushi|"
    r"Zalman|MSIRGB|MSI3Zone|MSIMystic|GigabyteRGB|GigabyteSuperIO|"
    r"AsusAuraCore|AsusTUFLaptop|HPOmen|LenovoMotherboard|"
    r"AlienwareMonitor|AlienwareController$|NZXTKraken|NZXTGrid|"
    r"CorsairCommanderCore|GigabyteAorusCPU|GigabyteAorusPCCase", re.I)
RGB_EXCLUDE_NAME = re.compile(
    r"motherboard|\bgpu\b|graphics|\bdram\b|memory|\bram\b|\bfan\b|"
    r"light ?strip|led strip|lighting kit|lighting node|commander|"
    r"hydro|\baio\b|liquid|pump|cpu cooler|liquid cooler|monitor|laptop|notebook|blade \d|"
    r"blade pro|blade \(|rog ally|microphone|\bmic\b|speaker|nzxt kraken|"
    r"gamepad|stream deck|key ?light|light ?bar|"
    r"headset stand|charging (dock|station|stand)|mouse bungee|bungee|\bdock\b|clevo keyboard|"
    r"power supply|\bpsu\b|\bcase\b|\bdesk\b|toypad|smart ?bulb|\bbulb\b|"
    r"cpu block|water ?block|reservoir|distro|flow meter|"
    r"external (hdd|ssd)|hard drive|enclosure", re.I)
HEADSET_KW = re.compile(
    r"headset|headphone|earbuds|kraken|blackshark|nari|thresher|tiamat|"
    r"man o'? ?war|electra|hammerhead|arctis|siberia|void|virtuoso|"
    r"astro a\d|zone (wired|wireless|750|vibe)|g43[0-9]|g53[0-9]|g63[0-9]|"
    r"g73[0-9]|g93[0-9]|g pro x(?! (superlight|mouse))|cloud|alpha s|"
    r"flight|revolver|stinger|orbit|delta|elo 7|kave|crossfade|"
    r"pulse 3d|inzone|elite headset|hs\d{2}\b|mmx|game ?one|"
    r"kraken|hanbo|oppo|buds", re.I)
MOUSEMAT_KW = re.compile(
    r"mousemat|mouse ?mat|mouse ?pad|mousepad|powerplay|firefly|"
    r"goliathus|mm800|mm700|polaris|mpad|desk ?mat|qck|strider|"
    r"glide|hard pad|cloth pad|rgb pad|mat controller|sense aimo|mp750|mp510", re.I)
MOUSE_KW = re.compile(
    r"\bmouse\b|\bmice\b|deathadder|viper|basilisk|naga|mamba|lancehead|"
    r"atheris|cobra|orochi|krait|abyssus|diamondback|taipan|imperator|"
    r"copperhead|boomslang|salmosa|lachesis|spectre|ouroboros|"
    r"kone|kova|kiro|kain|burst|nyth|tyon|leadr|clutch|castor|"
    r"aerox|rival|sensei|prime(?!.*keyboard)|kinzu|xai|ikari|"
    r"g ?pro(?! x)|g502|g903|g703|g603|g403|g303|g102|g203|g305|"
    r"g304|g pro wireless|superlight|mx master|mx anywhere|"
    r"m65|m55|dark core|ironclaw|harpoon|katar|scimitar|glaive|"
    r"nightsword|sabre|m75|m90|pulsefire|haste|dart|surge|"
    r"gladius|keris|chakram|pugio|strix impact|tuf gaming m\d|"
    r"rog spatha|rog sica|rog strix carry|harpe|m75|"
    r"model o|model d|model i|mm71[0-9]|mm72[0-9]|mp510|"
    r"ec[123]|za1[123]|fk[12]|s[12]\b.*mouse|xm1|op1|"
    r"vaxee|zygen|outset|np-01|g-wolves|hati|skoll|"
    r"xenon|gmo|gaming mouse|mm53\d|mm71\d|mm72\d|strix claw|claw|revenger|legion m300|redragon m9\d\d", re.I)
KEYBOARD_KW = re.compile(
    r"keyboard|keypad|numpad|blackwidow|cynosa|deathstalker|huntsman|"
    r"ornata|tartarus|orbweaver|apex|vulcan|magma|pyro|horde|isku|"
    r"ryos|suora|skeltr|arvo|valo|sova|k70|k95|k65|k68|k60|k55|k57|"
    r"k100|strafe|alloy|origins|elite rgb|fps pro|g213|g413|g513|"
    r"g610|g613|g815|g910|g915|gpro keyboard|pro x tkl|"
    r"strix scope|strix flare|rog falchion|rog azoth|rog claymore|"
    r"tuf gaming k\d|masterkeys|ck5[0-9]|ck6[0-9]|mk7[0-9]|"
    r"sk6[0-9]|gk6[0-9]|anne pro|ducky|wooting|mountain everest|"
    r"fnatic streak|streak|cherry mx|mx board|g80|"
    r"keychron|epomaker|royuan|evision|sinowealth|holtek|"
    r"summoner|valkyrie|winbond|zet |skyloong|sayo|"
    r"legion k\d|msi vigor|gk50|gk70|gk71|"
    r"aorus k\d|gigabyte k\d|force k\d|"
    r"hyperx alloy|redragon k\d|trust gxt|tecknet|"
    r"dark project|mintaka|n5312|gaizonggai|witmod|"
    r"aoc.*keyboard|acer.*keyboard|nitro.*keyboard|"
    r"alienware.*keyboard|aw510k|aw920k|aw768|aw568|"
    r"nzxt function|function (mini)?tkl|"
    r"evga z\d|evga x1[25]|"
    r"corsair k|logitech g\d.*keyboard|\bck\d{3}\b|\bmk\d{3}\b|700k|k500|k510|b820r|keyrox|poseidon|kp7|ymdk|raspberry pi 500|masterkeys|\bsk6\d\d\b", re.I)
# controller -> default kind when name/detect-fn give no clue
RGB_CTRL_KIND = [
    (re.compile(r"Keyboard|Keypad", re.I), "keyboard"),
    (re.compile(r"Mousemat", re.I), "unknown"),   # mousemat
    (re.compile(r"Mouse|Mice", re.I), "mouse"),
    (re.compile(r"Headset|Void|Kraken|Arctis|Siberia", re.I), "headset"),
]

def rgb_kind(name, ctrl_path, detect_fn):
    if RGB_EXCLUDE_NAME.search(name):
        return None
    hay = f"{name} {ctrl_path} {detect_fn}"
    if MOUSEMAT_KW.search(hay):
        return "unknown"  # mousemat
    if HEADSET_KW.search(name) or re.search(r"Headset|Void|Arctis|Siberia|KrakenV|Hanbo", ctrl_path):
        return "headset"
    if MOUSE_KW.search(name) or re.search(r"Mouse|Mice", ctrl_path + detect_fn):
        # keyboard controllers sometimes mention mouse in passing; name wins
        if KEYBOARD_KW.search(name) and not MOUSE_KW.search(name):
            return "keyboard"
        return "mouse"
    if KEYBOARD_KW.search(hay):
        return "keyboard"
    for rx, kind in RGB_CTRL_KIND:
        if rx.search(ctrl_path):
            return kind
    return None

def do_openrgb():
    src = "openrgb"
    # constants from all headers (name -> value, unambiguous only per dir first)
    const_by_dir = {}
    for f in glob.glob(f"{UP}/openrgb/Controllers/**/*", recursive=True):
        if not f.endswith((".h", ".hpp", ".cpp")):
            continue
        d = os.path.dirname(f)
        const_by_dir.setdefault(d, {})
        t = read(f)
        for name, val in re.findall(r"#define\s+([A-Za-z][A-Za-z0-9_]*)\s+\(?\s*(0x[0-9a-fA-F]+)\s*\)?", t):
            const_by_dir[d].setdefault(name, set()).add(int(val, 16))
        for name, val in re.findall(r"(?:constexpr|const)\s+(?:unsigned\s+)?(?:short|int|uint16_t)\s+([A-Za-z][A-Za-z0-9_]*)\s*=\s*(0x[0-9a-fA-F]+)", t):
            const_by_dir[d].setdefault(name, set()).add(int(val, 16))
    global_const = collections.defaultdict(set)
    for d, m in const_by_dir.items():
        for k, v in m.items():
            global_const[k] |= v
    def resolve(raw, d):
        raw = raw.strip()
        if re.fullmatch(r"0x[0-9a-fA-F]+", raw):
            return int(raw, 16)
        if re.fullmatch(r"\d+", raw):
            return int(raw)
        # walk up directories
        dd = d
        while dd.startswith(f"{UP}/openrgb"):
            vals = const_by_dir.get(dd, {}).get(raw)
            if vals and len(vals) == 1:
                return next(iter(vals))
            dd = os.path.dirname(dd)
        vals = global_const.get(raw)
        return next(iter(vals)) if vals and len(vals) == 1 else None

    macro_rx = re.compile(r"REGISTER_(HID(?:_WRAPPED)?_DETECTOR\w*|WOOTING_DETECTOR)\s*\(")
    for f in sorted(glob.glob(f"{UP}/openrgb/Controllers/**/*.cpp", recursive=True)):
        rel = f.split("Controllers/")[1]
        top = rel.split("/")[0]
        t = read(f)
        # strip // comments (keep strings simple: names rarely contain //)
        lines = []
        for line in t.splitlines():
            s = line.strip()
            if s.startswith("//"):
                # commented-out registration: record once per name
                m = re.search(r'REGISTER_\w+\s*\(\s*"([^"]+)"', s)
                if m:
                    exclude(src, "commented-out registration in upstream (not supported)",
                            f"{m.group(1)} [{top}]")
                continue
            lines.append(line)
        t2 = "\n".join(lines)
        for m in macro_rx.finditer(t2):
            # balanced parens
            depth, i, in_s = 0, m.end() - 1, None
            start = i
            while i < len(t2):
                ch = t2[i]
                if in_s:
                    if ch == in_s and t2[i - 1] != "\\":
                        in_s = None
                elif ch == '"':
                    in_s = ch
                elif ch == "(":
                    depth += 1
                elif ch == ")":
                    depth -= 1
                    if depth == 0:
                        break
                i += 1
            args_raw = t2[start + 1:i]
            args_raw = re.sub(r"/\*.*?\*/", "", args_raw, flags=re.S)
            args = row_fields(args_raw)
            if len(args) < 4:
                continue
            name = fstr(args[0])
            if not name:
                continue
            detect_fn = args[1].strip()
            vid = resolve(args[2], os.path.dirname(f))
            pid = resolve(args[3], os.path.dirname(f))
            if RGB_EXCLUDE_CTRL.search(top) and not re.search(
                    r"Keyboard|Mouse|Mousemat|Headset|Peripheral|Void|Keypad",
                    rel + " " + name + " " + detect_fn, re.I):
                exclude(src, "non-peripheral category (motherboard/GPU/RAM/fan/strip/monitor/laptop/cooler/etc.)",
                        f"{name} [{top}]")
                continue
            kind = rgb_kind(name, rel, detect_fn)
            if kind is None:
                exclude(src, "non-peripheral or unclassifiable category (not keyboard/mouse/headset/mousemat)",
                        f"{name} [{top}]")
                continue
            if vid is None or pid is None:
                exclude(src, "VID/PID constant not resolvable from upstream headers",
                        f"{name} [{top}] ({args[2].strip()}:{args[3].strip()})")
                continue
            brand = name.split()[0]
            if name.lower().startswith("attack shark"):
                brand = "Attack Shark"
            elif name.lower().startswith("anne pro"):
                brand = "Anne Pro"
            elif name.lower().startswith("das keyboard"):
                brand = "Das Keyboard"
            elif name.lower().startswith("red square"):
                brand = "Red Square"
            elif name.lower().startswith("raspberry pi"):
                brand = "Raspberry Pi"
            elif name == "AcerNitroHidKeyboardController":
                brand, name = "Acer", "Acer Nitro HID Keyboard"
            if name.lower().startswith("cooler master"):
                brand = "Cooler Master"
            elif name.lower().startswith("turtle beach"):
                brand = "Turtle Beach"
            elif name.lower().startswith("dark project"):
                brand = "Dark Project"
            fam = "openrgb-mousemat" if kind == "unknown" else "openrgb"
            add(brand, name, vid, pid, kind, fam, src)
    stat(src)["notes"].append("REGISTER_HID_DETECTOR* macros in Controllers/**/*.cpp; "
                               "keyboards/mice/headsets/mousemats only (mousemats kind=unknown, family=openrgb-mousemat); "
                               "receivers/docks/stands/bungees are accessories and excluded here "
                               "(PeriHub receiver identities are kept as kind=unknown).")

# ---------------------------------------------------------------- curated
def do_curated():
    curated = [
        ('ASUS ROG/TUF', 'ROG/TUF 外设（见 PeriHub/OpenKey 型号）', 0x0b05, 'asus-rog'),
        ('MSI', 'MSI 电竞外设', 0x1462, 'msi'), ('Gigabyte AORUS', 'AORUS 电竞外设', 0x1458, 'aorus'),
        ('HyperX', 'HyperX 外设', 0x03f0, 'hyperx'), ('Cooler Master', '酷冷至尊外设', 0x2516, 'coolermaster'),
        ('Roccat/Turtle Beach', 'Roccat 外设', 0x1e7d, 'roccat'), ('EVGA', 'EVGA 外设', 0x3842, 'evga'),
        ('NZXT', 'NZXT 外设', 0x1e71, 'nzxt'), ('Alienware', 'Alienware 外设', 0x187c, 'alienware'),
        ('Cherry', 'Cherry 键盘', 0x046a, 'cherry'), ('Ducky', 'Ducky 键盘', 0, 'ducky'),
        ('Fnatic', 'Fnatic 外设', 0, 'fnatic'), ('Mountain', 'Mountain 键盘', 0, 'mountain'),
        ('AOC', 'AOC 电竞外设', 0, 'aoc'), ('Lenovo Legion', '联想拯救者外设', 0x17ef, 'lenovo'),
        ('Keychron', 'Keychron 键盘/鼠标 (VIA/QMK)', 0x3434, 'via'),
        ('Wooting', 'Wooting 磁轴键盘', 0x31e3, 'wooting'),
        ('Glorious', 'Glorious 鼠标', 0x258a, 'sinowealth'), ('Pulsar', 'Pulsar 鼠标', 0x3710, 'compx'),
        ('Lamzu', 'Lamzu 鼠标', 0, 'compx'), ('WLMouse', 'WLMouse 鼠标', 0, 'compx'),
        ('VGN', 'VGN 鼠标', 0x3554, 'compx'), ('Rapoo', '雷柏外设', 0, 'rapoo'),
        ('Dareu', '达尔优外设', 0x260d, 'dareu-tg'), ('Attack Shark', 'Attack Shark 鼠标', 0, 'compx'),
        ('AJAZZ', '黑爵键盘', 0x0c45, 'sonix'), ('Royal Kludge', 'RK 键盘', 0, 'rk'),
        ('AULA', '狼蛛键盘', 0, 'aula'), ('Akko/MonsGeek', 'Akko/魔极客键盘', 0, 'royuan'),
    ]
    stat("curated")["notes"].append("Mainstream brand-level entries kept from before (public VIDs, pid=0).")
    for brand, model, vid, fam in curated:
        add(brand, model, vid, 0, 'unknown', fam, 'curated')

SOURCE_LABEL = {
    "perihub": "PeriHub (MIT)", "libratbag": "libratbag (MIT)",
    "openkey": "OpenKey catalog/models (MIT)", "openkey-via": "OpenKey VIA index (facts from the-via/keyboards)",
    "headsetcontrol": "HeadsetControl (GPL, facts only)",
    "openmouse": "OpenMouse mouse-protocol (AGPL, facts only)",
    "openmouse-keyboard": "OpenMouse keyboard-protocol (AGPL, facts only)",
    "openrgb": "OpenRGB (GPL, facts only)", "curated": "Curated brand-level",
}

def main():
    do_perihub()
    do_openkey()
    do_libratbag()
    do_headset()
    do_openmouse("mouse-protocol", "openmouse", "mouse")
    do_openmouse("keyboard-protocol", "openmouse-keyboard", "keyboard")
    do_openrgb()
    do_curated()
    entries.sort(key=lambda e: (e[0].lower(), e[1].lower(), e[2], e[3]))
    brand_by_lower = {}
    for e in entries:
        brand_by_lower.setdefault(e[0].lower(), e[0])
    brands = sorted(brand_by_lower.values(), key=str.lower)
    by_source = collections.Counter(e[6] for e in entries)
    by_kind = collections.Counter(e[4] for e in entries)
    with open(OUT, "w") as f:
        f.write("""/**
 * Generated device catalog - facts only (brand/model/VID/PID/kind/family).
 * Sources: PeriHub devices.json (MIT), libratbag data/devices (MIT),
 * OpenKey catalog/models/VIA index (MIT; VIA board names/IDs are facts
 * from the-via/keyboards), HeadsetControl device headers (GPL - names/IDs
 * facts only, no code), OpenMouse mouse+keyboard protocols (AGPL -
 * names/IDs facts only, no code), OpenRGB detector registrations
 * (GPL - names/IDs facts only; keyboards/mice/headsets/mousemats only),
 * plus curated mainstream brand entries (public VIDs, pid=0 = brand-level,
 * no invented PIDs). See docs/catalog-audit.md for per-source counts and
 * everything that could not be included. Regenerate: tools/gen-catalog.py
 * Tuple: [brand, model, vid, pid, kind, protocolFamily, source]
 */
export type CatalogTuple = [string, string, number, number, string, string, string];
export const CATALOG_DATA: CatalogTuple[] = [
""")
        for e in entries:
            f.write("  " + json.dumps(e, ensure_ascii=False) + ",\n")
        f.write("];\n")
    # ---- audit report
    lines = []
    lines.append("# UniPeri catalog audit\n")
    lines.append("Generated by `tools/gen-catalog.py` from upstream checkouts in `/tmp/up`. "
                 "Facts only (brand/model/VID/PID/kind/family); no GPL/AGPL code copied. "
                 "A row is one USB identity (VID:PID) for one named model; the same model "
                 "with wired/receiver/Bluetooth identities is multiple rows, and a shared "
                 "receiver identity used by several models is one row per model.\n")
    lines.append(f"## Final catalog\n\n- **{len(entries)} entries, {len(brands)} brands** "
                 f"(raw rows = deduped rows; dedup key is VID:PID+normalized model, "
                 f"or brand+model+VID for pid=0 brand-level rows).\n"
                 f"- By kind: " + ", ".join(f"{k} {v}" for k, v in sorted(by_kind.items())) +
                 " (unknown includes receivers and mousemats).\n"
                 f"- Rows with pid=0 (brand-level / no public PID upstream): {len(no_pid)}.\n")
    lines.append("## Per-source counts\n")
    lines.append("| Source | Upstream identities found | Included (new rows) | Duplicates (already represented) | Excluded |")
    lines.append("|---|---:|---:|---:|---:|")
    for src, st in stats.items():
        lines.append(f"| {SOURCE_LABEL.get(src, src)} | {st['upstream']} | {st['added']} | {st['dup']} | {st['excluded']} |")
    lines.append("")
    for src, st in stats.items():
        for note in st["notes"]:
            lines.append(f"- {SOURCE_LABEL.get(src, src)}: {note}")
    lines.append("\nUpstream count = identities the extractor found in that source "
                 "(for OpenMouse this includes unnamed SUPPORTED-filter identities; "
                 "for OpenRGB every REGISTER_HID_DETECTOR* registration incl. commented-out). "
                 "Included + duplicates + excluded = upstream for every source.\n")
    lines.append("## Included without a public PID (pid=0, brand-level recognition only)\n")
    lines.append("These named upstream devices have no public VID/PID in the source, or only a "
                 "shared/brand identity; they are in the catalog for search and brand-level "
                 "recognition and never exact-match a PID:\n")
    lines.append(", ".join(sorted(no_pid)) + "\n")
    lines.append("## Not included, with reason\n")
    if not excluded:
        lines.append("(none)\n")
    for (src, reason), names in sorted(excluded.items()):
        lines.append(f"### {SOURCE_LABEL.get(src, src)} - {reason} ({len(names)})\n")
        lines.append(", ".join(sorted(set(names))) + "\n")
    lines.append("## Duplicates (upstream identity already represented by an earlier source)\n")
    lines.append("These are in the catalog once, credited to the first source that listed them "
                 "(source order: PeriHub, OpenKey, libratbag, HeadsetControl, OpenMouse mouse, "
                 "OpenMouse keyboard, OpenRGB, curated). Listed here so every upstream identity "
                 "is accounted for:\n")
    for src in stats:
        names = dup_names.get(src) or []
        if names:
            lines.append(f"### {SOURCE_LABEL.get(src, src)} duplicates ({len(names)})\n")
            lines.append(", ".join(sorted(set(names))) + "\n")
    lines.append("## Brands\n")
    lines.append(", ".join(brands) + "\n")
    with open(AUDIT, "w") as f:
        f.write("\n".join(lines))
    print(len(entries), "entries,", len(brands), "brands")
    for src, st in stats.items():
        print(f"{src}: upstream={st['upstream']} added={st['added']} dup={st['dup']} excluded={st['excluded']}")
    print("by kind", dict(by_kind), "pid0", len(no_pid))

if __name__ == "__main__":
    main()
