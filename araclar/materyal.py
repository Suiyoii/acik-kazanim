"""Kazanımlara karşılık gelen açık materyallerin bağlantı dizinini üretir. Dosyaların kendisi kopyalanmaz.

Kullanım: python araclar/materyal.py <önbellek-klasörü> <veri-klasörü>   (derle.py'den sonra çalıştırılır)
Kaynaklar: anindamateryal.com, kazanimsorulari.com, tymm.meb.gov.tr, odsgm.meb.gov.tr, ogmmateryal.eba.gov.tr
"""
import html
import json
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.request
from collections import defaultdict
from pathlib import Path

BASLIK = {"User-Agent": "Mozilla/5.0 (kazanim-uygulamasi; baglanti dizini)"}
ANINDA = "https://anindamateryal.com"
KS = "https://www.kazanimsorulari.com"
OGM = "https://ogmmateryal.eba.gov.tr"

# (sitedeki ders adı, ilk sınıf, son sınıf) -> uygulamadaki ders numarası
ANINDA_DERS = [("hayat-bilgisi", 1, 3, 4), ("matematik", 1, 4, 2), ("matematik", 5, 8, 7), ("muzik", 1, 8, 32), ("turkce", 1, 4, 1), ("turkce", 5, 8, 6),
               ("ingilizce", 2, 8, 34), ("fen-bilimleri", 3, 8, 3), ("sosyal-bilgiler", 4, 7, 8), ("trafik-guvenligi", 4, 4, 33),
               ("insan-haklari-yurttaslik-ve-demokrasi", 4, 4, 5), ("bilisim-teknolojileri-ve-yazilim", 5, 6, 38),
               ("teknoloji-ve-tasarim", 7, 8, 65), ("inkilap-tarihi-ve-ataturkculuk", 8, 8, 9)]
# MEB "Öğrenme Etkinlikleri Seti 1": https://odsgm.meb.gov.tr/www/ogrenme-etkinlikleri-seti-1-2-subat-16-mart-2026/icerik/1530
ETKINLIK_SETI = {"5": ["turk5", "mat5_2", "fen5", "soss5_3", "ing5_3"], "6": ["turk6", "mat6", "fen6_2", "sos6_4"],
                 "9": ["tde9", "mat9", "fiz9", "kim9", "biyoo9", "cog9_2", "tar9", "ing9_2"],
                 "10": ["tde10", "mat10_2", "fiz10", "kim10", "biyoo10", "cog10", "tar10", "fell10_2"]}
SET_DERS = {"turk": 6, "mat": {"5": 7, "6": 7, "9": 18, "10": 18}, "fen": 3, "soss": 8, "sos": 8, "ing": {"5": 34, "9": 39}, "tde": 17, "fiz": 19, "kim": 20,
            "biyoo": 21, "cog": 22, "tar": 24, "fell": 23}
# 8. sınıf, ünitelere ayrılmış MEB örnek soruları (eski program)
SEKIZ = {6: "8-sinif-turkce-unitelendirilmis-ornek-sorular/icerik/678", 7: "8-sinif-matematik-unitelendirilmis-ornek-sorular/icerik/677",
         3: "8-sinif-fen-bilimleri-unitelendirilmis-ornek-sorular/icerik/676", 34: "8-sinif-ingilizce-unitelendirilmis-ornek-sorular/icerik/673",
         9: "8-sinif-tc-inkilap-tarihi-ve-ataturkculuk-unitelendirilmis-ornek-sorular/icerik/675"}
OGM_DERS = {"Biyoloji": 21, "Coğrafya": 22, "Fizik": 19, "İngilizce": 39, "Kimya": 20, "Matematik": 18, "Tarih": 24, "Türk Dili ve Edebiyatı": 17,
            "Felsefe": 23, "T.C. İnkılap Tarihi ve Atatürkçülük": 25}
OGM_BASLIK = {"yaziliya-hazirlaniyorum": "Yazılıya hazırlık PDF'i", "bireysel-ogrenme-etkinlikleri": "Bireysel öğrenme etkinlikleri",
              "konu-ozetleri": "Konu özetleri", "calisma-defterleri": "Çalışma defterleri"}


def getir(hedef, url):
    if not hedef.exists():
        hedef.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(urllib.request.Request(url, headers=BASLIK), timeout=60) as y:
            hedef.write_bytes(y.read())
        time.sleep(0.4)
    return html.unescape(hedef.read_text(encoding="utf-8", errors="replace"))


def kitap_pdf(ham, yol):
    """MEB kitap sayfasındaki PDF'in adresi; sayfada PDF yoksa sayfanın kendisi."""
    s = getir(ham / "kitap" / (yol.split("/")[2] + ".html"), "https://tymm.meb.gov.tr" + yol)
    m = re.search(r'data-pdf="([^"]+\.pdf)"', s)
    return "https://tymm.meb.gov.tr" + (m[1] if m else yol)


def sade_kod(k):
    return re.sub(r"\s+", "", unicodedata.normalize("NFC", k)).strip(".")


def sinif_no(n):
    return n + 1 if n <= 8 else n + 2


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ham, veri = Path(sys.argv[1]) / "materyal", Path(sys.argv[2])
    ix = json.loads((veri / "index.json").read_text(encoding="utf-8"))
    kodlar = defaultdict(set)
    for a in json.loads((veri / "ara.json").read_text(encoding="utf-8")):
        kodlar[(a[0], a[1])].add(sade_kod(a[3]))
    kazanim, ders = defaultdict(lambda: defaultdict(list)), defaultdict(list)

    # --- Anında Materyal: her öğrenme çıktısının ayrı sayfası var, liste sayfasında kod ve bağlantı yan yana
    harita = getir(ham / "aninda-sitemap.xml", ANINDA + "/sitemap-mufredat.xml")
    for yol in re.findall(r"<loc>[^<]*/mufredat-calisma-kagitlari/([1-8]-sinif/[^/<]+)</loc>", harita):
        n, ad = int(yol[0]), yol.split("/")[1]
        d = next((d for a, ilk, son, d in ANINDA_DERS if a == ad and ilk <= n <= son), None)
        if not d:
            continue
        s = getir(ham / "aninda" / (yol.replace("/", "_") + ".html"), f"{ANINDA}/mufredat-calisma-kagitlari/{yol}")
        for u, metin in re.findall(r'<a href="/mufredat-calisma-kagitlari/([1-8]-sinif/[^/"]+/[^"]+)">([^<]*)</a>', s):
            kod = sade_kod(metin.split(" — ")[0])
            if kod in kodlar[(d, n + 1)]:
                kazanim[f"{d}-{n + 1}"][kod].append(["a", u])

    # --- Kazanım Soruları (Fen Bilimleri): konu sayfası, içindeki kazanımların 2026 programındaki kodunu da yazıyor
    harita = getir(ham / "ks-sitemap.xml", KS + "/xml/sitemapKonularPHP.xml")
    for konu in sorted({int(k) for k in re.findall(r"konu_id=(\d+)", harita)}):
        s = getir(ham / "ks" / f"{konu}.html", f"{KS}/konu_detaylari.php?konu_id={konu}")
        baslik = re.sub(r"<[^>]+>|\s+", " ", (re.search(r"<h1[^>]*>(.*?)</h1>", s, re.S) or ["", ""])[1]).strip()
        yeni = {sade_kod(k) for k in re.findall(r"2026 baskısı:\s*([A-ZÇĞİÖŞÜ.0-9]+)", re.sub(r"<[^>]+>", "", s))}
        eski = re.match(r"F\.([48])\.\d+\.[1-9]\d*(?=\.)", baslik)
        for n in range(3, 9):
            if n + 1 not in {x[1] for x in kodlar if x[0] == 3}:
                continue
            uyan = {k for k in kodlar[(3, n + 1)] if k in yeni or (eski and int(eski[1]) == n and k.startswith(eski[0] + "."))}
            if not uyan:
                continue
            test = getir(ham / "ks-test" / f"{konu}.html", f"{KS}/mini_test.php?konu_id={konu}")
            if "Soru 1" not in re.sub(r"<[^>]+>|\s+", " ", test):
                continue
            for k in uyan:
                kazanim[f"3-{n + 1}"][k].append(["k", str(konu)])

    # --- MEB'in kitapları (ders sayfalarından)
    for f in (Path(sys.argv[1]) / "ders").glob("*.html"):
        s = html.unescape(f.read_text(encoding="utf-8"))
        d = next(x for x in ix["dersler"] if x["id"] == int(f.stem))
        for blok in re.findall(r'<article class="sinif-books__card".*?</article>', s, re.S):
            yol, ad = re.search(r'href="(/kitap/[^"]+)"[^>]*title="([^"]*)"', blok).groups()
            ad, sinif = re.sub(r"\s+", " ", ad).strip(), re.search(r'sinif-books__sinif">([^<]*)<', blok)
            if "Kılavuz" in ad:
                continue
            sn = sinif[1].strip() if sinif else ""
            m = re.match(r"(\d+)\.\s*Sınıf", sn)
            hedef = [sinif_no(int(m[1]))] if m else [10] if sn.lower().startswith("haz") else [int(x) for x in d["siniflar"]] if len(d["siniflar"]) == 1 else []
            tur = "c" if re.search(r"Destekleme|Zenginleştirme|Farklılaştırma|Çalışma Kitabı|BSU", ad) else "b"
            ders_kelime = re.sub(r"\s*\d+\.\s*Sınıf\s*", " ", ad)
            for h in hedef:
                ders[f"{d['id']}-{h}"].append([tur, ders_kelime.strip(), kitap_pdf(ham, yol), "MEB", "yeni"])

    for n, dosyalar in ETKINLIK_SETI.items():
        for x in dosyalar:
            d = SET_DERS[re.match(r"[a-z]+", x)[0]]
            d = d[n] if isinstance(d, dict) else d
            ders[f"{d}-{sinif_no(int(n))}"].append(["c", "Öğrenme Etkinlikleri Seti (şubat-mart konuları)", f"https://cdn.eba.gov.tr/yardimcikaynaklar/2026/02/etkinlik/{x}.pdf", "MEB"])
    for d, yol in SEKIZ.items():
        ders[f"{d}-9"].append(["t", "Ünitelere göre örnek sorular", "https://odsgm.meb.gov.tr/www/" + yol, "MEB", "eski"])

    # --- OGM Materyal: sınıf ve ders seçilmiş sayfa bağlantıları (araclar/ogm-baglanti.json, sitede gezilerek toplandı)
    for anahtar, url in json.loads((Path(__file__).parent / "ogm-baglanti.json").read_text(encoding="utf-8")).items():
        bolum, sn, ad = anahtar.split("|")
        if ad not in OGM_DERS:
            continue
        s = sinif_no(int(sn.split(".")[0]))
        for d in [OGM_DERS[ad]] + ([27] if ad == "İngilizce" else []):
            ders[f"{d}-{s}"].append(["t" if bolum == "yaziliya-hazirlaniyorum" else "c", OGM_BASLIK[bolum], url, "MEB OGM Materyal"] + (["eski"] if s == 14 else []))
    for d in set(OGM_DERS.values()) | {27}:
        for s in range(11, 15):
            if any(x["id"] == d and str(s) in x["siniflar"] for x in ix["dersler"]):
                ders[f"{d}-{s}"].append(["t", "Soru bankası (ders ve konu seçip test oluştur)", OGM + "/soru-bankasi", "MEB OGM Materyal"])

    # --- PDF olanların boyutu listede yazsın: ders kitapları 200 MB'ı bulabiliyor
    boyut_dosya = ham / "boyut.json"
    boyut = json.loads(boyut_dosya.read_text(encoding="utf-8")) if boyut_dosya.exists() else {}
    for x in (x for l in ders.values() for x in l if x[2].endswith(".pdf")):
        if x[2] not in boyut:
            try:
                with urllib.request.urlopen(urllib.request.Request(x[2], headers=BASLIK, method="HEAD"), timeout=60) as y:
                    boyut[x[2]] = max(1, round(int(y.headers["Content-Length"]) / 2**20))
            except urllib.error.HTTPError as h:
                print("  MEB'de açılmayan PDF:", h.code, x[2])
                boyut[x[2]] = 0
            time.sleep(0.2)
        x += [""] * (5 - len(x)) + [boyut[x[2]]]
    for k in ders:
        ders[k] = [x for x in ders[k] if len(x) < 6 or x[5]]
    boyut_dosya.write_text(json.dumps(boyut), encoding="utf-8")

    sira = {"t": 0, "c": 1, "b": 2}
    cikti = {"kazanim": kazanim, "ders": {k: sorted(v, key=lambda x: sira[x[0]]) for k, v in ders.items()}}
    (veri / "materyal.json").write_text(json.dumps(cikti, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{sum(len(v) for v in kazanim.values())} kazanıma özel bağlantı, {len(ders)} ders-sınıf için genel kaynak")
    ad = {d["id"]: d["ad"] for d in ix["dersler"]}
    for k, v in sorted(kazanim.items(), key=lambda x: tuple(map(int, x[0].split("-")))):
        d, s = map(int, k.split("-"))
        print(f"  {ad[d]} {ix['siniflar'][str(s)]}: {len(v)}/{len(kodlar[(d, s)])}")


main()
