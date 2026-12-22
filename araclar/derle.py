"""İndirilen ham MEB verisini uygulamanın okuduğu küçük JSON dosyalarına dönüştürür.

Kullanım: python araclar/derle.py <önbellek-klasörü> <çıktı-klasörü>
Gerekenler: beautifulsoup4 lxml openpyxl xlrd
"""
import html
import itertools
import json
import re
import shutil
import subprocess
import sys
import unicodedata
import urllib.request
from collections import defaultdict
from datetime import date
from pathlib import Path

import openpyxl
import xlrd
from bs4 import BeautifulSoup, NavigableString

OGRETIM_YILI = 2026
SINIF_AD = {1: "36-48 Ay", 15: "48-60 Ay", 16: "60-72 Ay", 10: "Hazırlık", 17: "Ortaöğretim Seçmeli", 18: "Ortaokul Seçmeli",
            **{i: f"{i - 1}. Sınıf" for i in range(2, 10)}, **{i: f"{i - 2}. Sınıf" for i in range(11, 15)}}
KADEME_AD = {2: "Temel Eğitim", 3: "Ortaöğretim", 9: "Spor Ortaokulu", 11: "Müzik Okulu"}

HARF = "A-ZÇĞİÖŞÜ"
KOD = re.compile(
    rf"^((?:[{HARF}][{HARF}a-z]{{0,7}}\d?[. ]\s?)?(?:[{HARF}]{{1,5}}\d?\.\s?)*(?:\d{{1,2}}\.)*\d{{0,2}}(?:(?<=\.)(?![IVX]+\.)[{HARF}]{{1,3}}\d*\.(?:\d{{1,2}}\.?)*|(?<=\.)[{HARF}]{{1,3}}\d+(?=\W))?)\s*[-–:]?\s*(?=\S)(.*)$", re.S)
SUREC = re.compile(r"^[a-zçğıöşü]{1,2}\s?[).]\s*")
_KOD_ONU = rf"(?:TDE|[{HARF}]{{2,5}}\.\d)\d*\.\d+\.\s*[“\"{HARF}]"
KOD_ORTASI = re.compile(rf"(?<=[a-zçğıöşü”\"’)])\s*(?={_KOD_ONU})|(?<=[.;:])\s+(?={_KOD_ONU})|\s{{6,}}(?=[{HARF}])|(?<=[a-zçğıöşü.”’)]) (?=[a-zçğış]\) [{HARF}])")


def duz(metin):
    metin = unicodedata.normalize("NFC", str(metin)).replace("\xa0", " ").replace("\u200b", "").replace("\xad", "")
    return re.sub(r"[ \t\r\f\v]+", " ", metin).strip()


def satirlar(metin):
    return [s for s in (duz(s) for s in str(metin).split("\n")) if s]


def kod_ayir(satir):
    """'KİM.9.1.1. Kimya ...' -> ('KİM.9.1.1', 'Kimya ...'); kod yoksa None."""
    m = KOD.match(satir)
    if not m:
        return None
    kod = re.sub(r"\s+", "", m[1]).strip(".")
    if len(re.findall(r"\d+", kod)) < 2 or not m[2].strip():
        return None
    return kod, m[2].strip(" -–:")


class Resimler:
    def __init__(self):
        self.adlar = set()

    def ekle(self, src):
        ad = src.rsplit("/", 1)[-1].split("?")[0]
        self.adlar.add(src)
        return ad


def temiz_html(dugum, resimler):
    """MEB'in Word kökenli HTML'ini yalın p/b/i/ul/table etiketlerine indirger."""
    ESLE = {"strong": "b", "b": "b", "em": "i", "i": "i", "sup": "sup", "sub": "sub", "ul": "ul", "ol": "ol", "li": "li",
            "table": "table", "tr": "tr", "td": "td", "th": "th", "p": "p", "div": "p", "br": "br"}

    def gez(d):
        if isinstance(d, NavigableString):
            return html.escape(re.sub(r"\s+", " ", unicodedata.normalize("NFC", str(d)).replace("\xa0", " ")), quote=False)
        if d.name == "img":
            return f'<img src="veri/r/{resimler.ekle(d.get("src", ""))}">' if d.get("src", "").startswith("/assets/") else ""
        ic = "".join(gez(c) for c in d.children)
        ad = ESLE.get(d.name)
        if ad == "br":
            return "<br>"
        if not ad:
            return ic
        if not ic.strip():
            return " " if ad in ("b", "i") else ""
        return f"<{ad}>{ic}</{ad}>"

    if not dugum.find(["p", "br", "li", "table"]):
        for metin in list(dugum.find_all(string=lambda s: "\n" in s)):
            metin.replace_with(BeautifulSoup("<br>".join(html.escape(p) for p in str(metin).split("\n")), "html.parser"))
    s = "".join(gez(c) for c in dugum.children)
    s = re.sub(r"</b>(\s*)<b>|</i>(\s*)<i>", lambda m: m[1] or m[2] or "", s)
    s = re.sub(r"<p>(?:\s|<br>)*|(?:\s|<br>)*</p>", lambda m: "<p>" if m[0].startswith("<p>") else "</p>", s)
    s = re.sub(r"\s+", " ", s).replace("<p></p>", "")
    return re.sub(r"^(?:\s|<br>)+|(?:\s|<br>)+$", "", s)


def cikti_satirlari(dugum):
    for br in dugum.find_all("br"):
        br.replace_with("\n")
    for blok in dugum.find_all(["p", "li", "div", "tr", "td"]):
        blok.append("\n")
    metin = KOD_ORTASI.sub("\n", unicodedata.normalize("NFC", dugum.get_text()).replace("\xa0", " "))
    sonuc = []
    for s in satirlar(metin):
        k = kod_ayir(s)
        if k:
            sonuc.append(["k", *k])
        elif SUREC.match(s):
            sonuc.append(["s", s])
        elif sonuc and sonuc[-1][0] in "ks" and (s[0].islower() or s[0] in ",;.)"):
            sonuc[-1][-1] += " " + s
        else:
            sonuc.append(["b", s])
    return sonuc


# ---------------------------------------------------------------- yıllık planlar

AYLAR = {}
for no, adlar in {1: "ocak january januar", 2: "şubat february februar", 3: "mart march märz", 4: "nisan april", 5: "mayıs may mai",
                  6: "haziran june juni", 7: "temmuz july", 8: "ağustos august", 9: "eylül eylü september", 10: "ekim october oktober",
                  11: "kasım november", 12: "aralık december dezember"}.items():
    for ad in adlar.split():
        AYLAR[ad] = no


def kucuk(s):
    return s.replace("İ", "i").replace("I", "ı").lower()


def kucuk_en(s):
    return unicodedata.normalize("NFC", s.replace("İ", "i").lower())


def ay_no(s):
    return AYLAR.get(kucuk(s)) or AYLAR.get(kucuk_en(s))


def hafta_coz(metin):
    """'7. Hafta:\\n 26-30 Ekim' -> (7, '2026-10-26', '2026-10-30')."""
    t = duz(str(metin).replace("\n", " "))
    no = re.search(r"(\d+)\s*\.*\s*(?:hafta|woche)|week\s*(\d+)", kucuk_en(t))
    if not no:
        return None
    n = int(no[1] or no[2])
    kalan = kucuk_en(t)[no.end():]
    parca = [(int(a), ay_no(b)) for a, b in re.findall(r"(\d{1,2})\.?\s*([^\W\d_]*)", kalan)]
    parca = [(g, a) for g, a in parca if 1 <= g <= 31]
    if len(parca) < 2 or not parca[1][1]:
        return n, None, None
    (g1, a1), (g2, a2) = parca[0], parca[1]
    a1 = a1 or (a2 if g1 <= g2 else (a2 - 2) % 12 + 1)
    try:
        bas, bit = (date(OGRETIM_YILI + (a < 8), a, g) for g, a in ((g1, a1), (g2, a2)))
    except ValueError:
        return n, None, None
    return n, bas.isoformat(), bit.isoformat()


BASLIKLAR = [
    ("ay", r"^(ay|month|monat)$"), ("hafta", r"^(hafta|week|woche)$"),
    ("saat", r"^(ders saati|class hours?|hour|unterrichtseinheiten)$"),
    ("gun", r"^(belirli gün|national (days|celebrations)|nationale und)"),
    ("surec", r"^(süreç bileşenleri|kazanım açıklaması|explanations|prozesskomponenten)"),
    ("cikti", r"^(öğrenme çıktıları|kazanım|learning outcomes|learning skills and|lernergebnisse)"),
    ("tema2", r"^theme$"),
    ("unite", r"^(ünite|tema\b|öğrenme alanı|unit|theme|lektion)"),
    ("konu", r"^(konu\b|içerik çerçevesi|content frame|inhaltsrahmen|functions and useful)"),
    ("metin", r"^metin$"),
    ("beceri", r"^(dinleme/izleme|okuma|konuşma|yazma)$"),
    ("olcme", r"^(ölçme|assessment|measurement|bewertung)"),
    ("sdb", r"^(sosyal ?- ?duygusal|social-emotional|sozial-emotionale)"),
    ("deger", r"^(değerler|values|werte)$"),
    ("okur", r"^(okuryazarlık|literacy|bildungskompetenzen)"),
    ("fark", r"^(farklılaştırma|zenginleştirme|differen)"),
    ("okul", r"^(okul temelli|school-based|schulbasierte)"),
    ("yontem", r"^(yöntem|methods|suggested contexts)"),
    ("disi", r"^(okul dışı|out.of.school)"),
]


def baslik_tur(metin):
    for aday in (kucuk(duz(metin.replace("\n", " "))), kucuk_en(duz(metin.replace("\n", " ")))):
        for tur, kalip in BASLIKLAR:
            if re.search(kalip, aday):
                return tur
    return None


def sayfalar(dosya):
    """(sayfa adı, satırlar) üretir; birleştirilmiş hücreler tüm alana yayılır."""
    if dosya.suffix.lower() == ".xls":
        kitap = xlrd.open_workbook(str(dosya), formatting_info=True)
        for ws in kitap.sheets():
            if ws.visibility:
                continue
            t = [[ws.cell_value(r, c) if c < ws.row_len(r) else "" for c in range(ws.ncols)] for r in range(ws.nrows)]
            for r1, r2, c1, c2 in ws.merged_cells:
                for r in range(r1, min(r2, ws.nrows)):
                    for c in range(c1, min(c2, ws.ncols)):
                        t[r][c] = t[r1][c1]
            yield ws.name, t
        return
    for ws in openpyxl.load_workbook(dosya, data_only=True):
        if ws.sheet_state != "visible":
            continue
        t = [["" if v is None else v for v in r] for r in ws.iter_rows(max_row=min(ws.max_row, 1000), values_only=True)]
        for m in ws.merged_cells.ranges:
            if m.min_row > len(t):
                continue
            v = t[m.min_row - 1][m.min_col - 1]
            for r in range(m.min_row - 1, min(m.max_row, len(t))):
                for c in range(m.min_col - 1, min(m.max_col, len(t[r]))):
                    t[r][c] = v
        yield ws.title, t


def hucre(v):
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    # Bazı planlarda hücre içi satır atlamak için Enter yerine onlarca boşluk kullanılmış.
    return "\n".join(satirlar(re.sub(r"(?<=\S)[ \t\xa0]{20,}(?=\S)", "\n", str(v))))


def satir_birlestir(metin):
    """Hücrede elle bölünmüş cümleleri birleştirir; 'a) ...' gibi maddeler ayrı kalır."""
    sonuc = []
    for s in metin.split("\n"):
        if sonuc and s[0].islower() and not SUREC.match(s) and sonuc[-1][-1] not in ".:;":
            sonuc[-1] += " " + s
        else:
            sonuc.append(s)
    return "\n".join(sonuc)


_HARFLI_KOD = rf"(?:[{HARF}]{{1,5}}\.\s?)+(?:\d{{1,2}}\.|[{HARF}]{{1,3}}\d*\.){{1,4}}(?:\d{{1,2}}|[{HARF}]{{1,3}}\d+)?\.?"
KOD_ARASI = re.compile(
    rf"(?<=[.;)])\s+(?=(?:[{HARF}]{{1,4}}\.)*\d{{1,2}}(?:\.\d{{1,2}}){{2,}}\.\s*[{HARF}])|(?<=\S)\s+(?=TDE\d\.\d+\.\s)"
    rf"|(?:(?<=[a-zçğıöşü)”\"’'])|(?<=[a-zçğıöşü)”\"’'][.,;:]))\s*(?={_HARFLI_KOD}\s*[{HARF}“\"][a-zçğıöşü])")
SONDA_KOD = re.compile(rf"\s+(?={_HARFLI_KOD}$)", re.M)
BECERI_ARASI = re.compile(r"(?<=\S)[,;]?\s+(?=(?:SDB|OB|KB|SELS|SELK|LS|BK|D|V|W|E)\d{1,2}(?:\.\d+)*\.?\s*[^\W\d_])")
SADE_KOD = re.compile(rf"^((?:[{HARF}]{{1,5}}\d?\.\s?)*(?:\d{{1,2}}\.)+(?:[{HARF}]{{1,3}}\d*\.?)*(?:\d{{1,2}}\.?)*)$")
KUME = itertools.count()
MADDE = "abcçdefgğhıijklmnoöpqrsştuüvwxyz"


def cikti_kodu(satir):
    """Açıklama sütunundaki başlık satırı: ('FB.5.1.1', '') ya da kodla birlikte kazanım metni."""
    satir = satir.strip('"“” ')
    m = SADE_KOD.match(satir)
    return (re.sub(r"\s+", "", m[1]).strip("."), "") if m else kod_ayir(satir)


def kazanim_ayir(kayit):
    """Birden çok kazanım içeren satırı, her kazanım kendi açıklamasıyla duracak şekilde böler."""
    kumeler, bekleyen = [], []  # [kod, metin, satırlar]
    for s in kayit.get("cikti", "").split("\n"):
        k = kod_ayir(s.lstrip('"“ '))
        if k:
            kumeler.append([k[0], k[1], bekleyen + [s]])
            bekleyen = []
        elif kumeler and (len(s) >= 40 or s.endswith((".", ":"))):
            kumeler[-1][2].append(s)
        else:
            bekleyen.append(s)
    if not kumeler or ("surec" not in kayit and len(kumeler) == 1):
        return [kayit]
    kumeler[-1][2] += bekleyen
    metinler = {kod: duz(m).strip(".") for kod, m, _ in kumeler}

    bloklar, son = [[None, []]], -1  # [kod, satırlar]
    for s in kayit.get("surec", "").split("\n"):
        k = cikti_kodu(s)
        if k:
            ayni = k[0] in metinler and duz(k[1]).strip(".") in ("", metinler[k[0]])
            bloklar.append([k[0], [] if ayni else [k[1] if k[0] in metinler else s]])
            son = -1
            continue
        if SUREC.match(s) and s[1:].lstrip()[:1] in (")", "."):
            sira = MADDE.find(s[0])
            tde = re.match(r"\w\)\s*(TDE\d\.\d+)\.\d", s)
            if sira <= son or (son < 0 and bloklar[-1][0] is None and bloklar[-1][1]):
                bloklar.append([tde[1] if tde else None, []])
            elif tde and not bloklar[-1][1]:
                bloklar[-1][0] = tde[1]
            son = sira
        bloklar[-1][1].append(s)
    bloklar = [b for b in bloklar if any(b[1])]

    # Kodu yazılmamış açıklamalar, açıklaması bulunmayan kazanımlarla sayıca tutuyorsa sırayla eşlenir.
    etiketli = {b[0] for b in bloklar}
    acikta, kodsuz = [k for k in metinler if k not in etiketli], [b for b in bloklar if b[0] is None]
    if len(acikta) == len(kodsuz):
        for b, kod in zip(kodsuz, acikta):
            b[0] = kod
    temel = {k: v for k, v in kayit.items() if k not in ("cikti", "surec")}
    kume_no = next(KUME)
    sonuc = []
    for i, (kod, _, l) in enumerate(kumeler):
        ac = [s for b in bloklar if b[0] == kod for s in b[1]]
        bloklar = [b for b in bloklar if b[0] != kod]
        sonuc.append({**temel, "_sira": (i, len(kumeler), kod, kume_no), "cikti": "\n".join(l), **({"surec": "\n".join(ac)} if ac else {})})
    # Hangi kazanıma ait olduğu belli olmayanlar uydurma eşleştirilmez, kendi paragrafında kalır.
    return sonuc + [{**temel, "surec": "\n".join(b[1])} for b in bloklar]


TATIL = re.compile(r"tat[iı]l|(?:ramazan|kurban) bayram|ferien|m[iı]dterm break|semester hol[iı]day")


def basliklari_dagit(haftalar):
    """Birden çok kazanımlı haftada hücreye alt alta yazılmış ünite ve konu adlarını kazanımlara dağıtır.

    Alt satır ayrı bir konu da olabilir, uzun bir adın devamı da. Ayrı sayılması için planın başka bir haftasında
    tek başına geçmesi gerekir; kazanımla eşleşmesi de o haftalardan öğrenilir.
    """
    satirlar_ = [r for h in haftalar for r in h.get("satir", [])]
    h_no = {id(r): h["no"] for h in haftalar for r in h.get("satir", [])}
    sade = lambda t: re.sub(r"\W+", "", kucuk(t))
    for alan in ("unite", "konu"):
        bilinen, kanit = set(), defaultdict(set)
        for r in satirlar_:
            if alan in r and r.get("_sira", (0, 1))[1] == 1:
                bilinen.add(sade(r[alan]))
                k = r["_sira"][2] if "_sira" in r else next((k[0] for k in map(kod_ayir, r.get("cikti", "").split("\n")) if k), None)
                if k:
                    kanit[k].add(sade(r[alan]))
        paylasilan = defaultdict(list)
        for r in satirlar_:
            if "\n" not in r.get(alan, ""):
                continue
            parcalar, tampon = [], []
            for l in r[alan].split("\n"):
                tampon.append(l)
                if sade(" ".join(tampon)) in bilinen:
                    parcalar.append(" ".join(tampon))
                    tampon = []
            if tampon:
                parcalar = [] if not parcalar or alan == "konu" else parcalar + [" ".join(tampon)]
            if not parcalar:
                r[alan] = r[alan] if alan == "konu" else r[alan].replace("\n", " ")
                continue
            i, n, kod, kume = r.get("_sira", (0, 1, None, -id(r)))
            paylasilan[(h_no[id(r)], kume)].append((r, parcalar))
            uyan = [t for t in parcalar if sade(t) in kanit[kod]]
            if len(uyan) == 1:
                r[alan] = uyan[0]
            elif len(parcalar) == n:
                r[alan] = parcalar[i]
            else:
                r[alan] = "\n".join(parcalar)
        # Hiçbir kazanıma düşmeyen bir ad kaldıysa dağıtımdan vazgeçilir, adların hepsi ortak başlık olur.
        for uyeler in paylasilan.values():
            if {t for _, l in uyeler for t in l} - {t for r, _ in uyeler for t in r[alan].split("\n")}:
                for r, l in uyeler:
                    r[alan] = "\n".join(l)
    for r in satirlar_:
        r.pop("_sira", None)
        if "konu" in r:
            # "*Söz varlığı *Yüzey anlam" gibi yıldızlı listeler tek satırda sıralanır.
            r["konu"] = ", ".join(t.strip(" \n,") for t in r["konu"].split("*") if t.strip()) if r["konu"].count("*") > 2 else satir_birlestir(r["konu"])
    for h in haftalar:
        if "satir" in h:
            h["satir"] = [r for i, r in enumerate(h["satir"]) if r not in h["satir"][:i]]


def plan_coz(tablo):
    bas = next((i for i, r in enumerate(tablo[:10]) if any(baslik_tur(str(c)) == "hafta" for c in r)), None)
    if bas is None:
        return None
    turler = [baslik_tur(str(c)) if str(c).strip() else None for c in tablo[bas]]
    adlar = [duz(str(c).replace("\n", " ")) for c in tablo[bas]]
    if "unite" not in turler and "tema2" in turler:
        turler[turler.index("tema2")] = "unite"
    program = "tymm" if any(t in ("sdb", "deger", "okur") for t in turler) else "eski"
    haftalar, sira = [], None
    for r in tablo[bas + 1:]:
        al = defaultdict(list)
        for i, tur in enumerate(turler):
            if not tur or i >= len(r):
                continue
            v = hucre(r[i])
            if tur == "beceri" and v:
                al["cikti"].append({"D": "Dinleme/İzleme", "O": "Okuma", "K": "Konuşma", "Y": "Yazma"}[adlar[i][0]])
                al["cikti"].append(v)
            elif v and v not in al[tur]:
                al[tur].append(v)
        kayit = {k: "\n".join(v) for k, v in al.items() if v}
        dolu = {hucre(c) for c in r if hucre(c)}
        if len(dolu) == 1:
            tek = next(iter(dolu))
            if re.search(r"tatil|holiday|break|ferien", kucuk_en(tek)) or re.search(r"tatil", kucuk(tek)):
                haftalar.append({"tatil": tek.replace("\n", " ")})
                sira = None
                continue
        h = hafta_coz(kayit.get("hafta", ""))
        if h:
            if sira is None or sira["no"] != h[0]:
                sira = {"no": h[0], "bas": h[1], "bit": h[2], "satir": []}
                haftalar.append(sira)
        if sira is None:
            continue
        kayit.pop("hafta", None)
        kayit.pop("ay", None)
        # Satır boyunca birleştirilmiş hücre her sütunda yinelenir; plan sonundaki mevzuat dipnotu da böyledir.
        # Tatil satırı önceki haftanın konusu sanılmasın: tatilleri uygulama takvimden kendisi yazıyor.
        tatil = next((v for v in map(kayit.get, ("saat", "unite", "konu")) if v and TATIL.search(kucuk_en(v)) and any(map(ay_no, re.findall(r"[^\W\d_]+", v)))), None)
        if tatil:
            kayit = {"gun": tatil} if "mayıs" in kucuk(tatil) else {}
        gorulen_metin = set()
        for k, v in list(kayit.items()):
            if v in gorulen_metin or v.startswith("Bu yıllık plan;"):
                del kayit[k]
            if k != "saat":
                gorulen_metin.add(v)
        if "tema2" in kayit:
            kayit["unite"] = (kayit.get("unite", "") + ". " + kayit.pop("tema2")).strip(". ")
        for k in kayit.keys() - {"unite", "konu", "saat"}:
            v = kayit[k]
            if k == "cikti":
                v = KOD_ARASI.sub("\n", v)
            elif k == "surec":
                v = SONDA_KOD.sub("\n", v)
            elif k in ("sdb", "deger", "okur"):
                v = BECERI_ARASI.sub("\n", v)
            kayit[k] = satir_birlestir(v)
        if any(k in kayit for k in ("unite", "konu", "cikti", "surec", "gun", "okul")):
            sira["satir"] += [r for r in kazanim_ayir(kayit) if r not in sira["satir"]]
    basliklari_dagit(haftalar)
    haftalar = [h for h in haftalar if "tatil" in h or h["satir"] or h["bas"]]
    return {"program": program, "haftalar": haftalar} if sum("no" in h for h in haftalar) >= 20 else None


# klasör adı öneki -> (ders adı, {sınıf: tymm ders id})
PLAN_DERS = [
    ("beden-egitimi-ve-oyun", "Beden Eğitimi ve Oyun", 31), ("beden-egitimi-ve-spor-dersi-taslak", "Beden Eğitimi ve Spor", 30),
    ("beden-egitimi-ve-spor", "Beden Eğitimi ve Spor", 36), ("bilisim", "Bilişim Teknolojileri ve Yazılım", 38),
    ("biyoloji", "Biyoloji", 21), ("cografya", "Coğrafya", 22), ("coklu-yabanci-dil-egitim-modeli-almanca", "Çoklu Yabancı Dil (Almanca)", 37),
    ("coklu-yabanci-dil-egitim-modeli-ingilizce", "Çoklu Yabancı Dil (İngilizce)", 35), ("fen-bilimleri", "Fen Bilimleri", 3),
    ("felsefe", "Felsefe", 23), ("fizik", "Fizik", 19), ("gorsel-sanatlar-dersi-taslak", "Görsel Sanatlar", 28), ("gorsel-sanatlar", "Görsel Sanatlar", 40),
    ("hayat-bilgisi", "Hayat Bilgisi", 4), ("ilkokul-matematik", "Matematik", 2), ("ilkokul-turkce", "Türkçe", 1),
    ("ingilizce-dersi-taslak", "İngilizce", 39), ("ingilizce", "İngilizce", 34), ("insan-haklari", "İnsan Hakları, Vatandaşlık ve Demokrasi", 5),
    ("kimya", "Kimya", 20), ("matematik", "Matematik", 18), ("muzik-dersi-taslak", "Müzik", 29), ("muzik", "Müzik", 32),
    ("ortaokul-matematik", "Matematik", 7), ("ortaokul-teknoloji", "Teknoloji ve Tasarım", 65), ("ortaokul-turkce", "Türkçe", 6),
    ("sosyal-bilgiler", "Sosyal Bilgiler", 8), ("tarih", "Tarih", 24), ("tc-inkilap", "T.C. İnkılap Tarihi ve Atatürkçülük", 9),
    ("temel-matematik", "Temel Matematik", 112), ("turk-dili", "Türk Dili ve Edebiyatı", 17),
]


LISE = {17, 18, 19, 20, 21, 22, 23, 24, 25, 27, 28, 29, 30, 39, 104, 105, 106, 107, 112}


def plan_kimligi(klasor, yol, sayfa, tablo):
    ad, ders = next((a, d) for o, a, d in PLAN_DERS if klasor.startswith(o))
    baslik = " ".join(duz(c) for c in dict.fromkeys(str(c) for r in tablo[:1] for c in r) if duz(c))
    izi = kucuk_en(unicodedata.normalize("NFKD", str(yol)).encode("ascii", "ignore").decode())
    if "hazirlik" in kucuk_en(sayfa).replace("ı", "i") or "hazırlık" in kucuk(sayfa):
        sinif = 10
    else:
        m = re.search(r"(?<!\d)(1[0-2]|[1-9])(?!\d)", re.sub(r"\(\d\)|\d saat|2019|2026|2027", "", kucuk(sayfa)))
        n = int(m[1]) if m else None
        sinif = None if n is None else (n + 1 if n <= 8 else n + 2)
    etiket = []
    if klasor.startswith("felsefe"):
        b = kucuk(baslik)
        for ipucu, a, d, s in (("mantık", "Mantık", 104, 17), ("psikoloji", "Psikoloji", 105, 17), ("sosyoloji", "Sosyoloji", 107, 17),
                               ("sosyal bilim çalışmaları", "Sosyal Bilim Çalışmaları", 106, 17)):
            if ipucu in b or ipucu[:9] in kucuk(sayfa) or (d == 106 and "sbç" in kucuk(sayfa)):
                ad, ders, sinif = a, d, s
                if d == 106:
                    etiket.append(f"{re.search(r'[123]', sayfa)[0]}. kademe")
                break
    if klasor.startswith("tarih") and "inkılap" in kucuk(sayfa):
        ad, ders = "T.C. İnkılap Tarihi ve Atatürkçülük", 25
    if ders not in LISE:
        pass
    elif "fen lises" in izi or "fen bil" in izi and "lises" in izi or re.search(r"fen b.l.mler", izi):
        etiket.append("Fen Lisesi")
    elif "sosyal b" in izi:
        etiket.append("Sosyal Bilimler Lisesi")
    elif "anadolu" in izi:
        etiket.append("Anadolu Lisesi")
    if "bulunmayan" in izi:
        etiket.append("Hazırlıksız lise")
    elif "bulunan" in izi:
        etiket.append("Hazırlıklı lise")
        ders = 27
    if m := re.search(r"(\d) saat", kucuk(sayfa)):
        etiket.append(f"{m[1]} saat")
    for ipucu, e in (("ada y", "ADA Yayınları"), ("hecce", "Hecce Yayınları"), ("meb y", "MEB Yayınları")):
        if ipucu in kucuk(sayfa):
            etiket.append(e)
    return ad, ders, sinif, " · ".join(etiket), baslik


def havuzla(haftalar):
    """Haftalar boyunca yinelenen uzun metinleri tek kez saklar: {"m": metinler, "h": haftalar}."""
    metinler = {}
    sira = [{"tatil": h["tatil"]} if "tatil" in h else
            {"no": h["no"], "s": [{k: metinler.setdefault(v, len(metinler)) for k, v in r.items()} for r in h["satir"]]}
            for h in haftalar]
    return {"m": list(metinler), "h": sira}


def yaz(yol, veri):
    yol.parent.mkdir(parents=True, exist_ok=True)
    yol.write_text(json.dumps(veri, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ham, cikti = Path(sys.argv[1]), Path(sys.argv[2])
    for alt in ("d", "p"):
        shutil.rmtree(cikti / alt, ignore_errors=True)
    resimler = Resimler()
    uyari = []

    # --- programlar
    dersler, ara = [], []
    sinif_dosya = defaultdict(list)
    for f in (ham / "uniteler").glob("*.json"):
        d, s = map(int, f.stem.split("-"))
        sinif_dosya[d].append((s, json.loads(f.read_text(encoding="utf-8"))))
    SIRA = [1, 15, 16, 2, 3, 4, 5, 6, 7, 8, 9, 18, 10, 11, 12, 13, 14, 17]
    for d in sorted(json.loads((ham / "dersler.json").read_text(encoding="utf-8")), key=lambda d: d["id"]):
        sayfa = (ham / "ders" / f"{d['id']}.html").read_text(encoding="utf-8")
        pdf = re.search(r'href="(/assets/pdf/[^"]+)"[^>]*class="sinif-page-header__pdf"', sayfa)
        ders = {"id": d["id"], "ad": re.sub(r"\s*Dersi\b", "", duz(d["dersAdi"])).replace("Ve Edebiyatı", "ve Edebiyatı").strip(),
                "kademe": d["kademe"], "url": d["url"], "pdf": pdf[1] if pdf else None, "siniflar": {}}
        for s, uniteler in sorted(sinif_dosya[d["id"]], key=lambda x: SIRA.index(x[0])):
            liste, ayrinti = [], {}
            for u in uniteler:
                soup = BeautifulSoup((ham / "unite" / f"{u['id']}.html").read_bytes(), "lxml")
                giris = soup.select_one(".unite-detail__intro")
                alanlar, ciktilar, saat = [], [], None
                for r in soup.select(".unite-detail__fields .row"):
                    t, v = r.select_one(".title"), r.select_one(".content")
                    if not t or not v:
                        continue
                    t = duz(t.get_text())
                    if t == "Ders Saati":
                        saat = duz(v.get_text())
                    elif t.startswith("Öğrenme Çıktıları"):
                        ciktilar = cikti_satirlari(v)
                    elif icerik := temiz_html(v, resimler):
                        alanlar.append([t, icerik])
                n = sum(c[0] == "k" for c in ciktilar)
                if not ciktilar and not alanlar:
                    uyari.append(f"boş ünite: {d['dersAdi']} {SINIF_AD[s]} #{u['id']}")
                    continue
                if not n:
                    uyari.append(f"kodlu çıktı yok: {d['dersAdi']} {SINIF_AD[s]} #{u['id']} {duz(u['title'])}")
                liste.append([u["id"], duz(u["title"]), saat, n] + ([duz(u["duzeyAd"])] if u.get("duzeyAd") else []))
                ayrinti[u["id"]] = {"giris": duz(giris.get_text()) if giris else "", "cikti": ciktilar, "alan": alanlar}
                ara += [[d["id"], s, u["id"], c[1], c[2]] for c in ciktilar if c[0] == "k"]
            ders["siniflar"][s] = liste
            if liste:
                yaz(cikti / "d" / f"{d['id']}-{s}.json", ayrinti)
        dersler.append(ders)

    # --- yıllık planlar
    planlar, gorulen = [], {}
    acik = ham / "acik"
    for arsiv in sorted((ham / "plan").iterdir()):
        hedef = acik / re.sub(r"_\d{8}_\d+_\d+$", "", arsiv.stem)
        if not hedef.exists():
            hedef.mkdir(parents=True)
            subprocess.run(["C:/Windows/System32/tar.exe" if sys.platform == "win32" else "bsdtar", "-xf", str(arsiv), "-C", str(hedef)], check=True)
        for dosya in sorted(hedef.rglob("*.xls*")):
            if "__MACOSX" in dosya.parts or dosya.name.startswith("~"):
                continue
            for sayfa, tablo in sayfalar(dosya):
                p = plan_coz(tablo) if tablo else None
                if not p:
                    if any(str(c).strip() for r in tablo for c in r):
                        uyari.append(f"plan okunamadı: {dosya.name} / {sayfa}")
                    continue
                ad, ders, sinif, etiket, baslik = plan_kimligi(hedef.name, dosya.relative_to(hedef), sayfa, tablo)
                if sinif is None:
                    uyari.append(f"sınıf bulunamadı: {dosya.name} / {sayfa}")
                    continue
                anahtar = (ders, sinif, etiket)
                if anahtar in gorulen:
                    uyari.append(f"çift plan: {anahtar} {dosya.name} / {sayfa}")
                    continue
                govde = json.dumps(p, ensure_ascii=False)
                gorulen[anahtar] = govde
                pid = len(planlar) + 1
                nolar = [h["no"] for h in p["haftalar"] if "no" in h]
                if nolar != list(range(1, 38)):
                    uyari.append(f"hafta sırası bozuk: {ad} {SINIF_AD[sinif]} {etiket} {nolar}")
                planlar.append({"id": pid, "ders": ders, "ad": ad, "sinif": sinif, "etiket": etiket, "program": p["program"]})
                yaz(cikti / "p" / f"{pid}.json", havuzla(p["haftalar"]))

    # --- eski programın kazanımları yalnızca planlarda var; aramaya onlar da girsin
    eklenen = set()
    for pl in planlar:
        if pl["program"] != "eski":
            continue
        for h in json.loads(gorulen[(pl["ders"], pl["sinif"], pl["etiket"])])["haftalar"]:
            for r in h.get("satir", []):
                for s in r.get("cikti", "").split("\n"):
                    k = kod_ayir(s)
                    if k and (pl["ders"], pl["sinif"], k[0]) not in eklenen:
                        eklenen.add((pl["ders"], pl["sinif"], k[0]))
                        ara.append([pl["ders"], pl["sinif"], -pl["id"], k[0], k[1], h["no"]])

    # --- henüz eski programla okutulan sınıfların Maarif Modeli'ne geçiş yılı. Geçiş öğrenci kuşağını izler:
    # bir alt sınıf bu yıl yeni programdaysa bu sınıf seneye geçer, değilse bir yıl daha bekler.
    program = {(pl["ders"], pl["sinif"]): pl["program"] for pl in planlar}
    for d in dersler:
        if d["kademe"] not in (2, 3):
            continue
        d["basla"] = {}
        for s in d["siniflar"]:
            bu, onceki = program.get((d["id"], s)), program.get((d["id"], s - 1))
            if bu == "eski":
                d["basla"][s] = OGRETIM_YILI + (2 if onceki == "eski" else 1)
            elif bu is None and s in (5, 9, 14):
                d["basla"][s] = OGRETIM_YILI + 1

    # --- ortak hafta takvimi: planların çoğunluğundaki tarihler
    sayac = defaultdict(lambda: defaultdict(int))
    for g in gorulen.values():
        for h in json.loads(g)["haftalar"]:
            if h.get("bas"):
                sayac[h["no"]][(h["bas"], h["bit"])] += 1
    takvim = [[n, *max(v, key=v.get)] for n, v in sorted(sayac.items())]
    for n, v in sayac.items():
        if len(v) > 1:
            uyari.append(f"hafta {n} tarihleri: {dict(v)}")

    yaz(cikti / "index.json", {"cekim": date.today().isoformat(), "yil": OGRETIM_YILI, "siniflar": SINIF_AD, "kademeler": KADEME_AD,
                               "dersler": dersler, "planlar": planlar, "takvim": takvim})
    yaz(cikti / "ara.json", ara)
    (cikti / "r").mkdir(exist_ok=True)
    for src in sorted(resimler.adlar):
        hedef = ham / "resim" / src.rsplit("/", 1)[-1].split("?")[0]
        if not hedef.exists():
            hedef.parent.mkdir(exist_ok=True)
            with urllib.request.urlopen("https://tymm.meb.gov.tr" + src, timeout=60) as y:
                hedef.write_bytes(y.read())
        shutil.copy(hedef, cikti / "r" / hedef.name)
    (ham / "uyari.txt").write_text("\n".join(uyari), encoding="utf-8")
    print(f"{len(dersler)} ders, {sum(len(u) for d in dersler for u in d['siniflar'].values())} ünite, {len(ara)} öğrenme çıktısı, "
          f"{len(planlar)} yıllık plan, {len(resimler.adlar)} görsel, {len(uyari)} uyarı")


main()
