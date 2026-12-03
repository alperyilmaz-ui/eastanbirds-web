"""
Gözlem Tahmin Oyunu — eBird senkronu (GitHub Actions ile çalışır).

Türkiye'de girilen eBird listelerini çekip repodaki checklists.json dosyasına yazar.
Her çalışmada: son 3 gün + bütçe kaldıkça geriye doğru dosyadaki "until" tarihine kadar.
Kurallar: complete liste, en az 10 tür (tür düzeyinde; sp./slash/melez sayılmaz),
sabit nokta (P21) ya da en fazla 5 km yürüyüş (P22).
Geçmiş listeler silinmez. eBird Basic Dataset'ten gelen eski listeler ayrı ve sabit
arsiv.json dosyasındadır; bu betik ona dokunmaz, sadece içindeki listeleri tekrar çekmez.

Dosya biçimi (v2): sp = [[anahtar, TR ad, EN ad], ...]; cl = [[liste, enlem, boylam, tarih, [sp indeksleri], yer], ...]
Anahtar eBird tür kodudur; EBD'den gelen türlerde ilk çalışmaya kadar bilimsel addır, burada koda çevrilir.
Kişisel konumlarda (hotspot olmayan) koordinat ~1 km'ye yuvarlanır, konum adı yazılmaz.

Gerekli secret: EBIRD_API_KEY
Sadece Python standart kütüphanesi kullanır.
"""
import json, os, sys, time, urllib.request, urllib.error
from datetime import datetime, timedelta, timezone

KEY = os.environ.get("EBIRD_API_KEY", "").strip()
OUT = os.environ.get("KG_OUT", "checklists.json")
ARCHIVE = os.environ.get("KG_ARCHIVE") or os.path.join(os.path.dirname(OUT), "arsiv.json")   # EBD arşivi (değişmez)
MIN_SPECIES, MAX_KM, KEEP_DAYS = 10, 5.0, 365
BUDGET = int(os.environ.get("KG_BUDGET", "900"))     # bir çalışmada en fazla liste detayı
API = "https://api.ebird.org/v2"


def eb(path):
    for attempt in range(4):
        req = urllib.request.Request(API + path, headers={"X-eBirdApiToken": KEY, "User-Agent": "eBirdSync/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code in (418, 429, 500, 502, 503, 504):
                time.sleep(2 * (attempt + 1)); continue
            raise
        except urllib.error.URLError:
            time.sleep(2 * (attempt + 1))
    raise RuntimeError("eBird erişilemedi: " + path)


def load_state():
    try:
        with open(OUT, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return {}


def main():
    if not KEY:
        sys.exit("EBIRD_API_KEY secret'ı yok")
    ist = timezone(timedelta(hours=3))
    today = datetime.now(ist).date()
    data = load_state()
    names = {}                                # anahtar -> [TR, EN] (taksonomide yoksa yedek)
    if isinstance(data.get("sp"), list):      # v2
        keys = [x[0] for x in data["sp"]]
        for x in data["sp"]: names[x[0]] = [x[1], x[2]]
        cl = {c[0]: [c[0], c[1], c[2], c[3], [keys[i] for i in c[4]], c[5] if len(c) > 5 else ""] for c in data.get("cl", [])}
    else:                                     # v1
        for k, v in (data.get("sp") or {}).items(): names[k] = v
        cl = {c[0]: c for c in data.get("cl", [])}
    seen = set(data.get("seen", []))          # reddedilen listeler (tekrar çekilmesin)
    archived, arch_newest = set(), ""
    try:
        with open(ARCHIVE, encoding="utf-8") as f:
            for c in json.load(f).get("cl", []):
                archived.add(c[0]); arch_newest = max(arch_newest, c[3])
    except FileNotFoundError:
        pass
    cursor = data.get("cursor") or str(today - timedelta(days=3))
    default_until = (datetime.strptime(arch_newest, "%Y-%m-%d").date() - timedelta(days=7)) if arch_newest else today - timedelta(days=KEEP_DAYS)
    until = data.get("until") or str(default_until)

    # taksonomi: tür kodu -> (kategori, reportAs, TR ad, EN ad)
    en = eb("/ref/taxonomy/ebird?fmt=json&locale=en")
    tr = {t["speciesCode"]: t["comName"] for t in eb("/ref/taxonomy/ebird?fmt=json&locale=tr")}
    tax = {t["speciesCode"]: (t["category"], t.get("reportAs"), tr.get(t["speciesCode"]) or t["comName"], t["comName"]) for t in en}

    def to_species(code):
        t = tax.get(code)
        if not t: return None
        if t[0] == "species": return code
        if t[0] in ("issf", "form", "domestic", "intergrade") and t[1] and tax.get(t[1], ("",))[0] == "species":
            return t[1]
        return None

    budget = BUDGET
    log = []

    def sync_day(day):
        nonlocal budget
        lists = eb(f"/product/lists/TR/{day.year}/{day.month}/{day.day}?maxResults=200")
        todo = [l for l in lists if (l.get("numSpecies") or 0) >= MIN_SPECIES
                and (l.get("subId") or l.get("subID")) not in cl and (l.get("subId") or l.get("subID")) not in seen
                and (l.get("subId") or l.get("subID")) not in archived]
        added = 0
        for l in todo:
            if budget <= 0:
                log.append(f"{day}: bütçe bitti"); return False
            budget -= 1
            sub = l.get("subId") or l.get("subID")
            try:
                v = eb(f"/product/checklist/view/{sub}")
            except Exception as e:
                print("hata", sub, e); continue
            time.sleep(0.15)
            loc = l.get("loc") or {}
            proto = v.get("protocolId")
            dist = v.get("effortDistanceKm")
            ok_proto = proto == "P21" or (proto == "P22" and dist is not None and dist <= MAX_KM)
            sp = []
            for o in v.get("obs", []):
                s = to_species(o.get("speciesCode"))
                if s and s not in sp: sp.append(s)
            lat, lng = loc.get("latitude", loc.get("lat")), loc.get("longitude", loc.get("lng"))
            if not (v.get("allObsReported") and ok_proto and len(sp) >= MIN_SPECIES and lat is not None and lng is not None):
                seen.add(sub); continue
            hot = bool(loc.get("isHotspot"))
            if not hot: lat, lng = round(lat, 2), round(lng, 2)
            parts = [loc.get("name") if hot else None, loc.get("subnational2Name"), loc.get("subnational1Name")]
            place = ", ".join(p for p in parts if p)
            date = (v.get("obsDt") or str(day))[:10]
            cl[sub] = [sub, round(lat, 5), round(lng, 5), date, sp, place]
            added += 1
        log.append(f"{day}: {len(lists)} liste, {len(todo)} aday, {added} eklendi")
        return True

    for back in range(3):
        sync_day(today - timedelta(days=back))
    cur = datetime.strptime(cursor, "%Y-%m-%d").date()
    while budget > 0 and str(cur) >= until:
        if not sync_day(cur): break
        cur -= timedelta(days=1)

    # bilimsel adla gelen (EBD) türleri eBird koduna çevir
    sci2code = {t["sciName"]: t["speciesCode"] for t in en if t["category"] == "species"}
    for c in cl.values():
        conv = []
        for k in c[4]:
            k2 = k if k in tax else sci2code.get(k, k)
            if k2 not in conv: conv.append(k2)
        c[4] = conv
    keep = sorted(cl.values(), key=lambda c: c[3], reverse=True)
    used = {s for c in keep for s in c[4]}
    def label(k):
        if k in tax: return [tax[k][2], tax[k][3]]
        return names.get(k, [k, k])
    order = sorted(used, key=lambda k: label(k)[0])
    idx = {k: i for i, k in enumerate(order)}
    out = {
        "v": 2,
        "updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "cursor": str(cur),
        "until": until,
        "sp": [[k] + label(k) for k in order],
        "cl": [[c[0], c[1], c[2], c[3], [idx[k] for k in c[4]], c[5]] for c in keep],
        "seen": sorted(seen)[-20000:],
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print("\n".join(log))
    print(f"toplam {len(keep)} liste, imleç {cur}")


if __name__ == "__main__":
    main()
