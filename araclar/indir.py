"""MEB'in tymm.meb.gov.tr sitesindeki ham veriyi yerel önbelleğe indirir.

Kullanım: python araclar/indir.py <önbellek-klasörü>
Dosya önbellekte varsa yeniden indirilmez; sıfırdan çekmek için klasörü silin.
"""
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

KOK = "https://tymm.meb.gov.tr"
BASLIK = {"User-Agent": "Mozilla/5.0 (kazanim-uygulamasi; tek seferlik veri indirme)"}


def getir(yol):
    url = KOK + urllib.parse.quote(yol, safe="/?=&%")
    for deneme in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=BASLIK), timeout=60) as y:
                veri = y.read()
            time.sleep(0.15)
            return veri
        except Exception:
            if deneme == 3:
                raise
            time.sleep(2 * (deneme + 1))


def onbellekli(hedef, yol):
    if not hedef.exists():
        veri = getir(yol)
        hedef.parent.mkdir(parents=True, exist_ok=True)
        hedef.write_bytes(veri)
    return hedef


def main():
    kok = Path(sys.argv[1])
    kok.mkdir(parents=True, exist_ok=True)

    liste = kok / "dersler.json"
    if not liste.exists():
        dersler, sayfa, tohum = {}, 1, None
        while True:
            yol = f"/Ders/GetProgramList?page={sayfa}" + (f"&seed={tohum}" if tohum is not None else "")
            sonuc = json.loads(getir(yol))
            tohum = sonuc.get("seed")
            for d in sonuc["items"]:
                dersler[d["id"]] = d
            if not sonuc.get("hasMore"):
                break
            sayfa += 1
        if len(dersler) != sonuc["totalCount"]:
            sys.exit(f"Eksik ders listesi: {len(dersler)}/{sonuc['totalCount']}")
        liste.write_text(json.dumps(list(dersler.values()), ensure_ascii=False, indent=1), encoding="utf-8")
    dersler = json.loads(liste.read_text(encoding="utf-8"))
    print(len(dersler), "ders")

    with ThreadPoolExecutor(4) as havuz:
        def ders_sayfasi(d):
            html = onbellekli(kok / "ders" / f"{d['id']}.html", f"/ogretim-programlari/ders/{d['url']}").read_text(encoding="utf-8")
            siniflar = re.findall(r'href="/ogretim-programlari/([^"/]+)/(\d+)" class="sinif-card__link"', html)
            return [(d, slug, int(s)) for slug, s in siniflar]

        ciftler = [c for grup in havuz.map(ders_sayfasi, dersler) for c in grup]
        print(len(ciftler), "ders-sınıf")

        def birimler(c):
            d, _, s = c
            yol = onbellekli(kok / "uniteler" / f"{d['id']}-{s}.json", f"/Unite/GetUnitelerByDersId?dersId={d['id']}&sinifId={s}")
            return [(u["url"], u["id"]) for u in json.loads(yol.read_text(encoding="utf-8"))]

        uniteler = sorted({u for grup in havuz.map(birimler, ciftler) for u in grup}, key=lambda u: u[1])
        print(len(uniteler), "ünite")
        list(havuz.map(lambda u: onbellekli(kok / "unite" / f"{u[1]}.html", f"/{u[0]}/unite/{u[1]}"), uniteler))

        planlar = []
        for kademe in ("temel-egitim", "ortaogretim"):
            html = onbellekli(kok / f"planlar-{kademe}.html", f"/taslak-cerceve-planlari/{kademe}").read_text(encoding="utf-8")
            planlar += re.findall(r'href="(/assets/file/[^"]+)"', html)
        list(havuz.map(lambda p: onbellekli(kok / "plan" / p.rsplit("/", 1)[1], p), planlar))
        print(len(planlar), "yıllık plan arşivi")


main()
