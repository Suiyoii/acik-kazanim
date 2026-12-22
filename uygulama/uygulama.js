"use strict";
const $ = (s) => document.querySelector(s);
const kacis = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const MEB = "https://tymm.meb.gov.tr";
const SINIF_SIRA = [1, 15, 16, 2, 3, 4, 5, 6, 7, 8, 9, 18, 10, 11, 12, 13, 14, 17];
const GERI = '<svg viewBox="0 0 24 24"><path d="m14 6-6 6 6 6"/></svg>';
const ILERI = '<svg viewBox="0 0 24 24"><path d="m10 6 6 6-6 6"/></svg>';
const KISI = '<svg viewBox="0 0 24 24"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7.5 8c.5-4 3.5-6 7.5-6s7 2 7.5 6"/></svg>';
const KALEM = '<svg viewBox="0 0 24 24"><path d="m4 20 1-4L16 5l3 3L8 19l-4 1Zm10-13 3 3"/></svg>';
const COP = '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5"/></svg>';
const ALANLAR = [["surec", "Süreç bileşenleri"], ["olcme", "Ölçme ve değerlendirme"], ["sdb", "Sosyal-duygusal öğrenme becerileri"], ["deger", "Değerler"],
  ["okur", "Okuryazarlık becerileri"], ["metin", "Metin"], ["fark", "Farklılaştırma"], ["yontem", "Yöntem ve teknikler"], ["okul", "Okul temelli planlama"], ["disi", "Okul dışı öğrenme"]];

let ix, araVeri;
const onbellek = new Map();

// ---- kayıt: tema ortak, geri kalan her şey profile ait
const bosProfil = (id) => ({ id, okul: "", ogretmen: "", brans: "", sinif: "", derslerim: [], islenen: {}, gizliGrup: [], gizliDers: [] });
const kayit = (() => {
  const k = JSON.parse(localStorage.getItem("kayit") || "{}");
  // 1.0 sürümünde profil yoktu; oradaki dersler ve işaretler ilk profile taşınır.
  return k.profiller ? k : { tema: "sistem", aktif: 1, profiller: [{ ...bosProfil(1), derslerim: k.derslerim || [], islenen: k.islenen || {} }] };
})();
const kaydet = () => localStorage.setItem("kayit", JSON.stringify(kayit));
const profil = () => kayit.profiller.find((p) => p.id === kayit.aktif);
const profilAd = (p) => p.okul || p.ogretmen || "Profil " + (kayit.profiller.indexOf(p) + 1);
const profilHarf = (p) => kacis((p.okul || p.ogretmen).split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toLocaleUpperCase("tr")).join("")) || KISI;

const TEMALAR = [["sistem", "Sistem"], ["acik", "Açık"], ["koyu", "Koyu"], ["siyah", "Siyah (OLED)"], ["osmium", "Osmium"], ["mocha", "Catppuccin Mocha"], ["latte", "Catppuccin Latte"],
  ["nord", "Nord"], ["gruvbox", "Gruvbox"], ["dracula", "Dracula"], ["tokyo", "Tokyo Night"], ["rosepine", "Rosé Pine"]];
const sistemKoyu = matchMedia("(prefers-color-scheme:dark)");
const gercekTema = (t) => (t !== "sistem" ? t : sistemKoyu.matches ? "koyu" : "acik");
function temaUygula() {
  document.documentElement.dataset.tema = gercekTema(kayit.tema);
  const c = getComputedStyle(document.documentElement);
  if (window.Android) Android.tema(c.getPropertyValue("--zemin").trim(), c.colorScheme === "dark");
}
sistemKoyu.addEventListener("change", temaUygula);
temaUygula();

async function getir(yol) {
  if (!onbellek.has(yol)) {
    const y = await fetch("veri/" + yol);
    if (!y.ok) throw new Error(yol);
    onbellek.set(yol, await y.json());
    if (onbellek.size > 40) onbellek.delete(onbellek.keys().next().value);
  }
  return onbellek.get(yol);
}

// ---- tarih ve program yılı
const gunISO = (t) => t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
const bugun = () => gunISO(new Date());
const ogretimYili = () => { const t = new Date(); return t.getFullYear() - (t.getMonth() < 8 ? 1 : 0); };
const yilAd = (y) => y + "-" + (y + 1);
const planGuncel = () => ogretimYili() === ix.yil;
const yeniProgram = (d, s) => !(d.basla && d.basla[s] > ogretimYili());
const AY = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const gunAy = (iso) => { const [, a, g] = iso.split("-").map(Number); return g + " " + AY[a - 1]; };
function aralik({ bas, bit, yaz }) {
  if (yaz) return gunAy(bas) + " Pazartesi gününden itibaren";
  return bas.slice(5, 7) === bit.slice(5, 7) ? +bas.slice(8) + "–" + gunAy(bit) : gunAy(bas) + " – " + gunAy(bit);
}
const gunEkle = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
/** Ders haftaları ve aralarındaki tatiller, tarih sırasıyla. Tatiller takvimdeki boşluklardan bulunur. */
function takvimSirasi() {
  const l = ix.takvim.map(([no, bas, bit]) => ({ no, bas, bit }));
  if (!planGuncel()) return l;
  let donem = 1;
  return l.flatMap((h, i) => {
    const sonra = l[i + 1], bas = gunEkle(h.bit, 3);
    if (!sonra) return [h, { tatil: "Yaz tatili", bas, bit: ix.yil + 1 + "-08-31", yaz: true }];
    if (sonra.bas <= bas) return [h];
    const bit = gunEkle(sonra.bas, -3), uzun = Date.parse(bit) - Date.parse(bas) > 7 * 864e5;
    if (uzun) donem = 2;
    return [h, { tatil: uzun ? "Yarıyıl tatili (sömestr)" : donem + ". dönem ara tatili", bas, bit }];
  });
}
/** Bugünün sıradaki yeri. Hafta sonunda bir sonraki hafta ya da tatil gösterilir. */
const simdikiYer = (l) => (planGuncel() ? l.findIndex((x) => x.bit >= bugun()) : 0);

// ---- ders ve plan
const dersBul = (id) => ix.dersler.find((d) => d.id === +id);
const sinifAd = (s) => ix.siniflar[s];
/** Bu yıl geçerli planlar: sınıf yeni programa geçtiyse eski programın planı listelenmez. */
const planlari = (d, s) => ix.planlar.filter((p) => p.ders === d.id && p.sinif === +s && (p.program === "tymm" || !yeniProgram(d, s)));
const anahtar = (p) => p.ders + "-" + p.sinif + "-" + p.etiket;
const benimMi = (k) => profil().derslerim.includes(k);
const islenenler = (k) => profil().islenen[ix.yil + "|" + k] || [];

// ---- gizleme
const GRUPLAR = [
  ["okuloncesi", "Okul öncesi", (d, s) => [1, 15, 16].includes(s)],
  ["ilkokul", "İlkokul", (d, s) => s >= 2 && s <= 5],
  ["ortaokul", "Ortaokul", (d, s) => s >= 6 && s <= 9],
  ["ortasec", "Ortaokul seçmeli dersleri", (d, s) => s === 18],
  ["lise", "Lise", (d, s) => s >= 10 && s <= 14],
  ["lisesec", "Lise seçmeli dersleri", (d, s) => s === 17],
  ["muzik", "Müzik okulu dersleri", (d) => d.kademe === 11],
  ["spor", "Spor ortaokulu dersleri", (d) => d.kademe === 9],
  ["dil", "Yaşayan diller ve lehçeler", (d) => d.ad.startsWith("Yaşayan Dil")],
];
const grupGizli = (d, s) => GRUPLAR.some(([g, , uyar]) => profil().gizliGrup.includes(g) && uyar(d, +s));
const gorunur = (d, s) => !profil().gizliDers.includes(d.id) && !grupGizli(d, s);
const sinifDersleri = (s) => ix.dersler.filter((d) => d.siniflar[s] && gorunur(d, s)).sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
const cevir = (l, x) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
function isle(k, no) {
  const l = islenenler(k);
  profil().islenen[ix.yil + "|" + k] = cevir(l, no).sort((a, b) => a - b);
  kaydet();
}
function haftaSatirlari(plan, no) {
  return plan.h.filter((h) => h.no === no).flatMap((h) => h.s).map((r) => Object.fromEntries(Object.entries(r).map(([k, i]) => [k, plan.m[i]])));
}

const KOD = /^((?:[A-ZÇĞİÖŞÜ][A-Za-zÇĞİÖŞÜçğıöşü]{0,7}\d?[. ]\s?)*(?:\d{1,2}\.)+(?:[A-ZÇĞİÖŞÜ]{1,3}\d*\.)?\d{0,2}\.?)\s*(?=[^\d\s.])/;
const kodlu = (s) => { const m = KOD.exec(s) || /^(TDE\d\.\d+\.)\s*/.exec(s); return m ? '<span class="kod">' + kacis(m[1]) + "</span> " + kacis(s.slice(m[0].length)) : kacis(s); };

const MADDE = /^([a-zçğıöşü]{1,2}\s?[).]|[•*-])\s*/;
const paragraflar = (metin, sinif) => metin.split("\n").map((s) => '<p class="' + (MADDE.test(s) ? sinif + " madde" : sinif) + '">' + kacis(s) + "</p>").join("");

/** Haftanın kazanımları. Birden fazlaysa her biri kendi konusu ve açıklamasıyla ayrı kutuda durur. */
function haftaHTML(satirlar) {
  const ek = {}, saat = satirlar.map((r) => r.saat || "").find((x) => /^\d[\d+*() ]{0,8}$/.test(x)), cok = satirlar.filter((r) => r.cikti).length > 1;
  let h = saat ? '<p class="unite">' + kacis(saat) + " ders saati</p>" : "", unite = "", konu = "", planlama = false;
  for (const r of satirlar) {
    for (const [k] of ALANLAR.slice(1)) if (r[k]) r[k].split("\n").forEach((x) => (ek[k] = ek[k] || new Set()).add(x));
    if (/^okul temelli planlama\W*$/i.test(r.unite || "") && !r.cikti) { planlama = true; continue; }
    let bas = "", ic = "";
    if (r.unite && r.unite !== unite) bas += '<p class="unite on">' + kacis(unite = r.unite) + "</p>";
    if (r.konu && r.konu !== konu) bas += '<p class="konu on' + (r.konu.length > 120 ? " uzun" : "") + '">' + kacis(konu = r.konu) + "</p>";
    const satir = (r.cikti || "").split("\n").filter(Boolean);
    // "Dinleme/İzleme", "Speaking" gibi beceri adları kutunun değil, altındaki kazanımların başlığıdır.
    while (cok && satir.length > 1 && satir[0].length < 40 && !KOD.test(satir[0]) && !MADDE.test(satir[0])) bas += '<p class="grup">' + kacis(satir.shift()) + "</p>";
    ic += satir.map((s) => '<p class="' + (MADDE.test(s) ? "surec madde" : "cikti") + '">' + kodlu(s) + "</p>").join("");
    if (r.surec) ic += (cok && !r.cikti ? '<p class="unite">Planda hangi kazanıma ait olduğu yazmıyor:</p>' : "") + paragraflar(r.surec, "surec");
    h += bas + (ic && cok ? '<div class="kazanim">' + ic + "</div>" : ic);
  }
  if (planlama) h += '<p class="not" style="margin:12px 0 0">Bu haftanın bir bölümü okul temelli planlamaya ayrılmış.</p>';
  const gun = [...new Set(satirlar.map((r) => r.gun).filter(Boolean))];
  if (gun.length) h += '<p class="surec on" style="border-color:var(--ana);margin-top:12px">' + kacis(gun.join("\n")) + "</p>";
  const d = ALANLAR.filter(([k]) => ek[k]).map(([k, ad]) => "<h3>" + ad + "</h3>" + paragraflar([...ek[k]].join("\n"), "satir")).join("");
  if (d) h += "<details><summary>Planın diğer sütunları</summary>" + d + "</details>";
  return h || '<p class="unite">MEB planında bu hafta için kazanım yazılmamış.</p>';
}
function haftaMetni(satirlar) {
  const l = [];
  let konu = "";
  for (const r of satirlar) {
    const p = [r.konu !== konu && r.konu, r.cikti, r.surec].filter(Boolean).join("\n");
    konu = r.konu || konu;
    if (p) l.push(p);
  }
  return l.join("\n\n");
}

// ---- ekran iskeleti
function cerceve({ baslik, alt, geri, sekme, html, sag = "", ust = "" }) {
  $("#ust").innerHTML = '<div class="bas">' + (geri ? '<button class="geri" data-is="geri" aria-label="Geri">' + GERI + "</button>" : "") +
    "<h1>" + kacis(baslik) + (alt ? "<small>" + kacis(alt) + "</small>" : "") + "</h1>" + sag + "</div>" + ust;
  $("#ana").innerHTML = html;
  document.querySelectorAll("#alt a").forEach((a) => {
    a.classList.toggle("secili", a.dataset.s === sekme);
    a.toggleAttribute("aria-current", a.dataset.s === sekme);
  });
}
let bildirimZaman;
function bildir(m) {
  const b = $("#bildirim");
  b.textContent = m;
  b.classList.add("acik");
  clearTimeout(bildirimZaman);
  bildirimZaman = setTimeout(() => b.classList.remove("acik"), 1800);
}
async function kopyala(metin) {
  if (window.Android) Android.kopyala(metin);
  else await navigator.clipboard.writeText(metin);
  bildir("Kopyalandı");
}

// ---- ekranlar
let seciliYer = null;
const metinler = new Map();

/** Üstteki ders düğmeleri: sınıf ya da ders hepsinde aynıysa yalnızca değişen kısım yazılır. */
function dersSecenekleri() {
  const l = profil().derslerim.map((k) => {
    const [dId, sId] = k.split("-"), etiket = k.split("-").slice(2).join("-"), d = dersBul(dId);
    return d && { k, d, sId: +sId, etiket, p: planlari(d, sId).find((x) => x.etiket === etiket) };
  }).filter(Boolean);
  for (const x of l) x.ad = x.p ? x.p.ad : x.d.ad;
  l.sort((a, b) => SINIF_SIRA.indexOf(a.sId) - SINIF_SIRA.indexOf(b.sId) || a.ad.localeCompare(b.ad, "tr"));
  const tekSinif = l.every((x) => x.sId === l[0].sId), tekDers = l.every((x) => x.ad === l[0].ad);
  for (const x of l) x.yazi = tekSinif ? x.ad : tekDers ? sinifAd(x.sId) : sinifAd(x.sId).replace(". Sınıf", "") + " · " + x.ad;
  for (const x of l) x.tam = x.yazi + (x.etiket && l.some((y) => y !== x && y.yazi === x.yazi) ? " (" + x.etiket + ")" : "");
  return l;
}

async function dersKarti({ k, d, sId, etiket, p, ad }, no, biten) {
  let h = '<section class="kart"><div class="dbas"><a class="g" href="#/d/' + d.id + "/" + sId + (p ? "/" + p.id : "") + '"><h2>' + kacis(ad) + " · " + sinifAd(sId) + "</h2>" + (etiket ? "<small>" + kacis(etiket) + "</small>" : "") + "</a></div>";
  if (!p) {
    return h + '<p class="konu">' + (yeniProgram(d, sId) && d.basla && d.basla[sId] ? "Bu sınıf artık Maarif Modeli'yle okutuluyor." : "MEB bu ders için yıllık plan yayımlamamış.") + '</p><div class="dugmeler"><a class="dugme" href="#/d/' + d.id + "/" + sId + '">Temalara bak</a></div></section>';
  }
  const satirlar = haftaSatirlari(await getir("p/" + p.id + ".json"), no), isl = islenenler(k), tamam = isl.includes(no), sonIs = isl[isl.length - 1];
  metinler.set(k, haftaMetni(satirlar));
  h += haftaHTML(satirlar) + '<div class="dugmeler"><button class="dugme' + (tamam ? " tamam" : "") + '" data-is="isle" data-k="' + kacis(k) + '" data-n="' + no + '" aria-pressed="' + tamam + '">' + (tamam ? "✓ İşlendi" : "İşlendi olarak işaretle") +
    '</button><button class="dugme" data-is="kopya" data-k="' + kacis(k) + '">Kopyala</button>' + materyalDugmesi(satirlar, "#/m/" + p.id + "/" + no) + "</div>";
  if (sonIs) h += '<p class="kaynak" style="margin:12px 0 0">Kaldığın yer: ' + sonIs + ". hafta" + (planGuncel() && biten > sonIs ? ", takvimin " + (biten - sonIs) + " hafta gerisindesin" : "") + "</p>";
  return h + "</section>";
}

async function haftaEkrani() {
  const l = takvimSirasi(), simdi = simdikiYer(l), yer = seciliYer === null ? simdi : seciliYer, x = l[yer];
  const biten = l.slice(0, simdi).filter((y) => y.no).length;
  let h = "", ust = "";
  if (!planGuncel()) h += '<p class="not uyari">' + yilAd(ogretimYili()) + " yıllık planları uygulamada henüz yok. Aşağıda " + yilAd(ix.yil) + " planı hafta sırasıyla duruyor, tarihler geçen yıla ait. Programlar bölümü yeni yıla göre güncel.</p>";
  const durum = !planGuncel() || yer !== simdi ? "" : x.bas > bugun() ? " · sırada" : x.no ? " · bu hafta" : " · şu an";
  h += '<div class="haftabar"><button data-is="hafta" data-n="' + (yer - 1) + '" aria-label="Önceki"' + (yer <= 0 ? " disabled" : "") + ">" + GERI + "</button><div><b>" + (x.no ? x.no + ". hafta" : x.tatil) + "</b><small>" + aralik(x) + durum +
    '</small></div><button data-is="hafta" data-n="' + (yer + 1) + '" aria-label="Sonraki"' + (yer >= l.length - 1 ? " disabled" : "") + ">" + ILERI + "</button></div>";
  if (yer !== simdi) h += '<div class="dugmeler" style="margin:0 0 16px"><button class="dugme" data-is="hafta" data-n="' + simdi + '">Bugüne dön</button></div>';

  metinler.clear();
  const dersler = dersSecenekleri();
  if (!x.no) {
    const sonra = l[yer + 1];
    h += '<div class="bos"><h2>Okullar tatil</h2><p>' + (sonra ? "Dersler " + gunAy(sonra.bas) + " Pazartesi günü " + sonra.no + ". haftayla devam ediyor." : yilAd(ix.yil) + " ders yılı " + gunAy(l[yer - 1].bit) + " Cuma günü " + (l[yer - 1].bit < bugun() ? "bitti." : "bitiyor.")) + "</p>" +
      (sonra ? '<button class="dugme dolu" data-is="hafta" data-n="' + (yer + 1) + '">' + sonra.no + ". haftaya bak</button>" : "") + "</div>";
  } else if (!dersler.length) {
    h += '<div class="bos"><h2>Henüz ders eklemedin</h2><p>Girdiğin dersleri ekle, her hafta kazanımları burada hazır dursun.</p><a class="dugme dolu" href="#/p">Ders ekle</a></div>';
  } else {
    const secili = dersler.find((y) => y.k === profil().secili) || dersler[0];
    if (dersler.length > 1) ust = '<div class="secici">' + dersler.map((y) => '<button data-is="derssec" data-k="' + kacis(y.k) + '" aria-pressed="' + (y === secili) + '">' + kacis(y.tam) + (islenenler(y.k).includes(x.no) ? " ✓" : "") + "</button>").join("") + "</div>";
    h += await dersKarti(secili, x.no, biten);
  }
  const ben = profil();
  cerceve({
    baslik: "Bu hafta", alt: (ben.okul || ben.ogretmen || kayit.profiller.length > 1 ? profilAd(ben) + " · " : "") + yilAd(planGuncel() ? ix.yil : ogretimYili()), sekme: "hafta", html: h, ust,
    sag: '<a class="profil" href="#/r" aria-label="Profiller">' + profilHarf(ben) + "</a>",
  });
  const sec = $(".secici [aria-pressed=true]");
  if (sec) sec.parentNode.scrollLeft = sec.offsetLeft - (sec.parentNode.clientWidth - sec.offsetWidth) / 2;
}

function programEkrani() {
  const grup = [["Okul öncesi", [1, 15, 16]], ["İlkokul", [2, 3, 4, 5]], ["Ortaokul", [6, 7, 8, 9, 18]], ["Lise", [10, 11, 12, 13, 14, 17]]]
    .map(([ad, l]) => [ad, l.filter((s) => sinifDersleri(s).length)]).filter(([, l]) => l.length);
  cerceve({
    baslik: "Programlar", alt: "Sınıf düzeyini seç", sekme: "program",
    html: (grup.length ? "" : '<div class="bos"><h2>Bütün dersler gizli</h2><p>Hangi derslerin görüneceğini ayarlardan seçebilirsin.</p><a class="dugme dolu" href="#/s">Ayarları aç</a></div>') + grup.map(([ad, l]) => '<h2 class="bolum">' + ad + '</h2><div class="cipler">' + l.map((s) => '<a class="cip" href="#/p/' + s + '">' + sinifAd(s).replace("Ortaokul ", "").replace("Ortaöğretim ", "") + "</a>").join("") + "</div>").join(""),
  });
}

function sinifEkrani(s) {
  const dersler = sinifDersleri(s), gizli = ix.dersler.filter((d) => d.siniflar[s]).length - dersler.length;
  const kademeler = [2, 3, 9, 11].filter((k) => dersler.some((d) => d.kademe === k));
  cerceve({
    baslik: sinifAd(s), alt: dersler.length + " ders", geri: true, sekme: "program",
    html: kademeler.map((k) => (kademeler.length > 1 ? '<h2 class="bolum">' + ix.kademeler[k] + "</h2>" : "") + '<div class="liste">' + dersler.filter((d) => d.kademe === k).map((d) => {
      const u = d.siniflar[s], n = u.reduce((t, x) => t + x[3], 0);
      const bilgi = !yeniProgram(d, s) ? "Eski program, " + yilAd(d.basla[s]) + " yılında değişiyor" : u.length ? u.length + " tema/ünite, " + n + " öğrenme çıktısı" : "Yalnızca PDF";
      return '<a class="ok" href="#/d/' + d.id + "/" + s + '"><span class="g">' + kacis(d.ad) + "<small>" + bilgi + "</small></span></a>";
    }).join("") + "</div>").join("") + (gizli ? '<p class="kaynak">' + gizli + ' ders gizli. <a href="#/s">Ayarlardan açabilirsin</a></p>' : ""),
  });
}

async function dersEkrani(dId, s, planId) {
  const d = dersBul(dId), planlar = planlari(d, s), yeni = yeniProgram(d, s);
  const p = planlar.find((x) => x.id === +planId) || planlar.find((x) => benimMi(anahtar(x))) || planlar[0];
  const planAcik = !!p && (planId !== undefined ? planId !== "0" : !yeni), taban = "#/d/" + dId + "/" + s + "/";
  const k = p ? anahtar(p) : profil().derslerim.find((x) => x.startsWith(dId + "-" + s + "-")) || dId + "-" + s + "-";
  let h = "";
  if (!yeni) h += '<p class="not uyari">Bu sınıf ' + yilAd(ogretimYili()) + " yılında eski programla okutuluyor. Maarif Modeli'ne " + yilAd(d.basla[s]) + " yılında " + (d.basla[s] - ix.yil > 1 ? "geçmesi bekleniyor" : "geçiyor") + "; uygulama o yıl kendiliğinden yeni programı gösterir.</p>";
  if (p) h += '<div class="sekme"><button data-is="git" data-h="' + taban + '0" class="' + (planAcik ? "" : "secili") + '">' + (yeni ? "Temalar" : "Yeni program") + '</button><button data-is="git" data-h="' + taban + p.id + '" class="' + (planAcik ? "secili" : "") + '">Yıllık plan</button></div>';
  if (planAcik && planlar.length > 1) h += '<div class="suz"><select data-is="plansec" aria-label="Plan türü">' + planlar.map((x) => '<option value="' + taban + x.id + '"' + (x === p ? " selected" : "") + ">" + kacis(x.etiket || "Genel") + "</option>").join("") + "</select></div>";
  h += '<div class="dugmeler" style="margin:0 0 16px"><button class="dugme ' + (benimMi(k) ? "tamam" : "dolu") + '" data-is="ekle" data-k="' + kacis(k) + '">' + (benimMi(k) ? "✓ Derslerimde" : "Derslerime ekle") + "</button>" +
    (d.pdf ? '<a class="dugme" href="' + MEB + kacis(d.pdf) + '">Program PDF</a>' : "") + '<button class="dugme" data-is="dersgizle" data-n="' + d.id + '">' + (profil().gizliDers.includes(d.id) ? "Göster" : "Gizle") + "</button></div>";

  if (planAcik) {
    const v = await getir("p/" + p.id + ".json"), l = takvimSirasi(), simdi = simdikiYer(l), siradaki = planGuncel() && l.slice(simdi).find((x) => x.no), isl = islenenler(k);
    if (!planGuncel()) h += '<p class="not uyari">Bu plan ' + yilAd(ix.yil) + " yılına ait. Tarihler geçen yılındır.</p>";
    const satir = (t) => {
      if (!t.no) return '<div class="tatil' + (t === l[simdi] ? " simdi" : "") + '"><span class="g">' + t.tatil + "<small>" + aralik(t) + (t === l[simdi] && t.bas <= bugun() ? " · şu an" : "") + "</small></span></div>";
      const r = haftaSatirlari(v, t.no), konu = [...new Set(r.map((x) => x.konu || x.unite || x.okul).filter(Boolean))].join(", ").replace(/([^\s:,;.(–-])\n(?=[A-ZÇĞİÖŞÜ][a-zçğıöşü])/g, "$1, ").replace(/\n/g, " ");
      const bu = t === siradaki;
      return '<a class="ok' + (bu ? " simdi" : "") + '" href="#/h/' + p.id + "/" + t.no + '"><span class="g">' + t.no + ". hafta" + (isl.includes(t.no) ? " ✓" : "") + "<small>" + aralik(t) + (bu ? (t.bas > bugun() ? " · sıradaki hafta" : " · bu hafta") : "") + "</small>" +
        (konu ? "<small>" + kacis(konu.length > 110 ? konu.slice(0, 110) + "…" : konu) + "</small>" : "") + "</span></a>";
    };
    if (siradaki) h += '<div class="liste">' + satir(siradaki) + "</div>";
    h += '<h2 class="bolum">Tüm haftalar</h2><div class="liste">' + l.map(satir).join("") + "</div>";
  } else {
    const u = d.siniflar[s];
    let duzey;
    h += u.length ? '<div class="liste">' + u.map((x) => (x[4] && x[4] !== duzey ? '<div><b class="g">' + kacis(duzey = x[4]) + "</b></div>" : "") +
      '<a class="ok" href="#/u/' + dId + "/" + s + "/" + x[0] + '"><span class="g">' + kacis(x[1] || "Başlıksız tema") + "<small>" + [x[3] && x[3] + " öğrenme çıktısı", x[2] && /^\d+$/.test(x[2]) && x[2] + " ders saati"].filter(Boolean).join(", ") + "</small></span></a>").join("") + "</div>"
      : '<div class="bos"><h2>Kazanımlar yalnızca PDF\'de</h2><p>MEB bu dersin temalarını sitesine tek tek girmemiş. Yukarıdaki düğmeden program PDF\'ini açabilirsin.</p></div>';
  }
  cerceve({ baslik: d.ad, alt: sinifAd(s), geri: true, sekme: "program", html: h });
}

async function uniteEkrani(dId, s, uId, kod) {
  const d = dersBul(dId), u = (await getir("d/" + dId + "-" + s + ".json"))[uId], x = d.siniflar[s].find((y) => y[0] === +uId);
  metinler.clear();
  metinler.set("u", u.cikti.map((c) => (c[0] === "k" ? c[1] + ". " + c[2] : c[1])).join("\n"));
  let h = u.giris ? "<details><summary>Temanın amacı</summary><p>" + kacis(u.giris) + "</p></details>" : "";
  if (u.cikti.length) {
    h += '<h2 class="bolum">Öğrenme çıktıları ve süreç bileşenleri</h2><section class="kart">' + u.cikti.map((c) =>
      c[0] === "k" ? '<p class="cikti"' + (kod && c[1] === kod ? ' id="hedef"' : "") + '><span class="kod">' + kacis(c[1]) + ".</span> " + (kod && c[1] === kod ? "<mark>" + kacis(c[2]) + "</mark>" : kacis(c[2])) + "</p>"
        : c[0] === "s" ? '<p class="surec">' + kacis(c[1]) + "</p>" : '<p class="grup">' + kacis(c[1]) + "</p>").join("") +
      '<div class="dugmeler"><button class="dugme" data-is="kopya" data-k="u">Kopyala</button><a class="dugme" href="#/mt/' + dId + "/" + s + "/" + uId + '">Materyal bul</a></div></section>';
  }
  h += '<h2 class="bolum">Programın diğer bölümleri</h2>' + u.alan.map(([ad, ic]) => '<details class="kart" style="padding:4px 16px;margin:0 0 8px"><summary>' + kacis(ad) + '</summary><div class="zengin">' + ic + "</div></details>").join("");
  h += '<p class="kaynak"><a href="' + MEB + "/" + d.url + "/unite/" + uId + '">Bu temayı MEB sitesinde aç</a></p>';
  cerceve({ baslik: x[1] || "Tema", alt: d.ad + " · " + sinifAd(s) + (x[2] ? " · " + x[2] + " ders saati" : ""), geri: true, sekme: "program", html: h });
  const hedef = $("#hedef");
  if (hedef) hedef.scrollIntoView({ block: "center" });
}

async function planHaftaEkrani(pId, no) {
  const p = ix.planlar.find((x) => x.id === +pId), k = anahtar(p), t = takvimSirasi().find((h) => h.no === +no);
  const r = haftaSatirlari(await getir("p/" + pId + ".json"), +no), tamam = islenenler(k).includes(+no);
  metinler.clear();
  metinler.set(k, haftaMetni(r));
  cerceve({
    baslik: p.ad + " · " + no + ". hafta", alt: [sinifAd(p.sinif), p.etiket, aralik(t)].filter(Boolean).join(" · "), geri: true, sekme: "program",
    html: '<section class="kart">' + haftaHTML(r) + '<div class="dugmeler"><button class="dugme' + (tamam ? " tamam" : "") + '" data-is="isle" data-k="' + kacis(k) + '" data-n="' + no + '" aria-pressed="' + tamam + '">' + (tamam ? "✓ İşlendi" : "İşlendi olarak işaretle") +
      '</button><button class="dugme" data-is="kopya" data-k="' + kacis(k) + '">Kopyala</button>' + materyalDugmesi(r, "#/m/" + pId + "/" + no) + "</div></section>",
  });
}

// ---- materyaller: Anında Materyal çalışma kâğıtları, mini testler ve MEB kaynakları
const materyalDugmesi = (satirlar, h) => (satirlar.some((r) => r.cikti) ? '<a class="dugme" href="' + h + '">Materyal bul</a>' : "");
const slugla = (s) => sade(s).replace(/â/g, "a").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const baglanti = (url, ad, not) => '<a class="ok" href="' + kacis(url) + '"><span class="g">' + kacis(ad) + "<small>" + kacis(not) + "</small></span></a>";

/** Haftanın satırlarından kazanımları çıkarır: {kod, metin, konu, unite}. */
function haftaKazanimlari(satirlar) {
  const l = [];
  let unite = "", konu = "";
  for (const r of satirlar) {
    unite = r.unite || unite;
    konu = r.konu || konu;
    for (const s of (r.cikti || "").split("\n")) {
      const m = KOD.exec(s) || /^(TDE\d\.\d+\.)\s*/.exec(s);
      if (m && !l.some((x) => x.kod === m[1])) l.push({ kod: m[1], metin: s.slice(m[0].length), konu, unite });
      else if (!m && l.length && s.length > 40 && !/^([a-zçğıöşü]\s?[).]|[•*-])/.test(s)) l[l.length - 1].metin += " " + s;
    }
  }
  if (!l.length) for (const r of satirlar) if (r.cikti) { l.push({ kod: "", metin: r.konu || r.unite || r.cikti.split("\n")[0], konu: r.konu || "", unite }); break; }
  return l;
}
const AM = "https://anindamateryal.com", AM_YOL = AM + "/mufredat-calisma-kagitlari/";
const ZORLUK = { easy: "Kolay", medium: "Orta", hard: "Zor" };
const bekleyen = new Map();
let istekNo = 0;
window.yanit = (no, metin) => { const f = bekleyen.get(no); bekleyen.delete(no); if (f) f(metin); };
const siteden = (adres) => new Promise((f) => { bekleyen.set(++istekNo, f); Android.sayfaGetir(istekNo, adres); });

/** Kazanım sayfasındaki kâğıt listesi; site bunu sayfanın içine JSON olarak yazıyor. */
async function kagitlar(yol) {
  const anahtar = "am:" + yol;
  if (!onbellek.has(anahtar)) {
    const m = /<script id="outcome-seo-data"[^>]*>([\s\S]*?)<\/script>/.exec((await siteden(AM_YOL + yol)) || "");
    if (!m) return null;
    onbellek.set(anahtar, JSON.parse(m[1]).materials || []);
  }
  return onbellek.get(anahtar);
}
async function kagitYukle(kutu) {
  if (kutu.dataset.durum) return;
  kutu.dataset.durum = "yukleniyor";
  kutu.innerHTML = '<p class="aciklama">Çalışma kâğıtları yükleniyor…</p>';
  let l = null;
  try { l = await kagitlar(kutu.dataset.am); } catch (e) { console.error(e); }
  if (!kutu.isConnected) return;
  const site = '<a class="dugme" href="' + kacis(AM_YOL + kutu.dataset.am) + '">Sitede aç</a>';
  if (!l) {
    delete kutu.dataset.durum;
    kutu.innerHTML = '<p class="aciklama">Çalışma kâğıtları alınamadı. İnternet bağlantını kontrol et.</p><div class="dugmeler" style="margin-top:0"><button class="dugme" data-is="kagityenile">Yeniden dene</button>' + site + "</div>";
    return;
  }
  kutu.innerHTML = '<div class="liste ic">' + l.map((x) => '<button class="kagit" data-is="kagit" data-k="' + kacis(x.id) + '" data-n="' + kacis(x.title) + '">' +
    '<span class="g"><b>' + kacis(x.title) + "</b><small>" +
    [ZORLUK[x.difficulty], x.studentPages && x.studentPages + " sayfa"].filter(Boolean).join(" · ") + '</small><small class="yonerge">' + kacis(x.instruction || "") + '</small><small class="durum" role="status"></small></span></button>').join("") +
    '</div><p class="aciklama">Kaynak: Anında Materyal. <a href="' + kacis(AM_YOL + kutu.dataset.am) + '" style="text-decoration:underline">Sitede aç</a></p>';
}
window.pdfBitti = (kimlik, oldu) => document.querySelectorAll(".kagit").forEach((e) => {
  if (e.dataset.k !== kimlik) return;
  e.removeAttribute("aria-busy");
  e.querySelector(".durum").textContent = oldu ? "✓ PDF'lerimde" : "PDF alınamadı. Yeniden dokun ya da sitede aç.";
});

async function materyalEkrani({ d, s, alt, kazanimlar }) {
  const v = await getir("materyal.json"), ozel = v.kazanim[d.id + "-" + s] || {}, eski = !yeniProgram(d, s), uzun = kazanimlar.length > 3;
  const kart = (x) => {
    const l = ozel[x.kod.replace(/\s/g, "").replace(/\.$/, "")] || [], unite = slugla(x.unite || "");
    const kagit = l.filter((y) => y[0] === "a"), test = l.filter((y) => y[0] === "k");
    // Türkçede aynı kazanım her temada yeniden geçer; haftanın temasındaki sayfa seçilir.
    const sayfa = kagit.find((y) => { const t = y[1].split("/"); return t.length > 3 && unite.includes(t[2].replace(/^\d+-(tema|unite)-/, "")); }) || kagit[0];
    const bas = (x.kod ? '<span class="kod">' + kacis(x.kod.replace(/\.?$/, ".")) + "</span> " : "") + kacis(x.metin);
    const ic = (sayfa ? '<div data-am="' + kacis(sayfa[1]) + '"></div>' : "") +
      (test.length ? '<div class="liste ic">' + test.map((y) => baglanti("https://www.kazanimsorulari.com/mini_test.php?konu_id=" + y[1], "Mini test çöz", "Kazanım Soruları, çevrim içi")).join("") + "</div>" : "");
    if (!ic) return '<section class="kart"><p>' + bas + '</p><p class="aciklama" style="margin:6px 0 0">Bu kazanım için hazır çalışma kâğıdı yok.</p></section>';
    return uzun ? '<details class="kart uzun"><summary><span class="g">' + bas + "<small>" + [sayfa && "çalışma kâğıdı", test.length && "mini test"].filter(Boolean).join(" ve ") + "</small></span></summary>" + ic + "</details>"
      : '<section class="kart"><p style="margin-bottom:12px">' + bas + "</p>" + ic + "</section>";
  };
  const genel = (v.ders[d.id + "-" + s] || []).filter((x) => !x[4] || (x[4] === "eski") === eski);
  cerceve({
    baslik: "Materyaller", alt, geri: true, sekme: yigin[yigin.length - 2] === "#/" ? "hafta" : "program",
    html: kazanimlar.map(kart).join("") + (genel.length ? '<h2 class="bolum">Bu dersin MEB kaynakları</h2><div class="liste">' +
      genel.map((x) => baglanti(x[2], x[1], x[3] + (x[5] ? " · PDF, " + x[5] + " MB" : ""))).join("") + "</div>" : "") +
      '<div class="liste">' + '<a class="ok" href="#/i"><span class="g">PDF\'lerim<small>Açtığın PDF\'ler, internetsiz de açılır</small></span></a></div>' +
      '<p class="kaynak">Materyaller için internet gerekir. Bu siteler uygulamaya ait değil, kullanmadan önce içeriğe göz at.</p>',
  });
  if (!uzun) document.querySelectorAll("[data-am]").forEach(kagitYukle);
}
function pdfListesi() {
  const l = JSON.parse(Android.pdfListe()), mb = (b) => (b < 1048576 ? Math.max(1, Math.round(b / 1024)) + " KB" : Math.round(b / 1048576) + " MB");
  cerceve({
    baslik: "PDF'lerim", alt: l.length ? l.length + " dosya, " + mb(l.reduce((t, x) => t + x.boyut, 0)) : "", geri: true, sekme: "ayar",
    html: l.length ? '<div class="liste">' + l.map((x) => '<div class="ikili"><button data-is="pdfac" data-k="' + x.k + '"><span class="g">' + kacis(x.ad) + "<small>" + kacis([x.kaynak, mb(x.boyut)].filter(Boolean).join(" · ")) +
      '</small></span></button><button class="sil" data-is="pdfsil" data-k="' + x.k + '" aria-label="' + kacis(x.ad) + ' dosyasını sil">' + COP + "</button></div>").join("") + "</div>"
      : '<div class="bos"><h2>Henüz PDF açmadın</h2><p>Materyaller bölümünde açtığın çalışma kâğıtları ve kitaplar burada birikir.</p></div>',
  });
}
async function haftaMateryali(pId, no) {
  const p = ix.planlar.find((x) => x.id === +pId), r = haftaSatirlari(await getir("p/" + pId + ".json"), +no);
  await materyalEkrani({ d: dersBul(p.ders), s: p.sinif, alt: p.ad + " · " + sinifAd(p.sinif) + " · " + no + ". hafta", kazanimlar: haftaKazanimlari(r) });
}
async function uniteMateryali(dId, s, uId) {
  const d = dersBul(dId), u = (await getir("d/" + dId + "-" + s + ".json"))[uId], unite = d.siniflar[s].find((y) => y[0] === +uId)[1];
  await materyalEkrani({ d, s, alt: d.ad + " · " + sinifAd(s) + " · " + unite, kazanimlar: u.cikti.filter((c) => c[0] === "k").map((c) => ({ kod: c[1], metin: c[2], konu: "", unite })) });
}

// ---- arama
const sade = (s) => s.toLocaleLowerCase("tr").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i");
let araDurum = { q: "", s: "", d: "" };
async function araEkrani() {
  cerceve({
    baslik: "Ara", sekme: "ara",
    html: '<input class="ara" type="search" placeholder="Kazanım, konu ya da kod (FB.5.1.1)" value="' + kacis(araDurum.q) + '" aria-label="Arama" enterkeyhint="search"><div class="suz"><select data-f="s" aria-label="Sınıf"><option value="">Tüm sınıflar</option>' +
      SINIF_SIRA.filter((s) => sinifDersleri(s).length).map((s) => '<option value="' + s + '"' + (araDurum.s === String(s) ? " selected" : "") + ">" + sinifAd(s) + "</option>").join("") + '</select><select data-f="d" aria-label="Ders"></select></div><div id="sonuc"></div>',
  });
  dersSuzgeci();
  if (!araVeri) araVeri = (await (await fetch("veri/ara.json")).json()).map((x) => ({ x, m: sade(x[3] + " " + x[4] + " " + dersBul(x[0]).ad) }));
  sonucYaz();
}
function dersSuzgeci() {
  const l = ix.dersler.filter((d) => (araDurum.s ? [araDurum.s] : Object.keys(d.siniflar)).some((s) => d.siniflar[s] && gorunur(d, s))).sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
  if (!l.some((d) => String(d.id) === araDurum.d)) araDurum.d = "";
  $("[data-f=d]").innerHTML = '<option value="">Tüm dersler</option>' + l.map((d) => '<option value="' + d.id + '"' + (araDurum.d === String(d.id) ? " selected" : "") + ">" + kacis(d.ad) + (d.kademe === 3 ? " (lise)" : "") + "</option>").join("");
}
function sonucYaz() {
  const kutu = $("#sonuc");
  if (!kutu || !araVeri) return;
  const t = sade(araDurum.q).split(/\s+/).filter(Boolean);
  if (!t.length && !(araDurum.s && araDurum.d)) { kutu.innerHTML = '<div class="bos"><p>' + araVeri.length.toLocaleString("tr") + " kazanım içinde ara. Sınıf ve ders seçersen hepsi listelenir.</p></div>"; return; }
  const acik = new Set(ix.dersler.flatMap((d) => Object.keys(d.siniflar).filter((s) => gorunur(d, s)).map((s) => d.id + "-" + s)));
  const b = araVeri.filter(({ x, m }) => acik.has(x[0] + "-" + x[1]) && (!araDurum.s || x[1] === +araDurum.s) && (!araDurum.d || x[0] === +araDurum.d) && t.every((k) => m.includes(k)));
  kutu.innerHTML = b.length ? '<h2 class="bolum">' + b.length.toLocaleString("tr") + " sonuç" + (b.length > 100 ? ", ilk 100'ü" : "") + '</h2><div class="liste">' + b.slice(0, 100).map(({ x }) =>
    '<a href="' + (x[2] < 0 ? "#/h/" + -x[2] + "/" + x[5] : "#/u/" + x[0] + "/" + x[1] + "/" + x[2] + "/" + encodeURIComponent(x[3])) + '"><span class="g"><small>' + kacis(dersBul(x[0]).ad) + " · " + sinifAd(x[1]) + (x[2] < 0 ? " · eski program" : yeniProgram(dersBul(x[0]), x[1]) ? "" : " · " + yilAd(dersBul(x[0]).basla[x[1]]) + " programı") + '</small><span class="kod">' + kacis(x[3]) + ".</span> " + kacis(x[4]) + "</span></a>").join("") + "</div>"
    : '<div class="bos"><h2>Sonuç yok</h2><p>Daha kısa bir sözcük dene ya da süzgeçleri kaldır.</p></div>';
}

// ---- ayarlar ve profiller
const anahtarSatiri = (is, n, ad, acik, not) => '<button role="switch" aria-checked="' + acik + '" data-is="' + is + '" data-n="' + n + '"><span class="g">' + kacis(ad) + (not ? "<small>" + not + "</small>" : "") + '</span><span class="anahtar"></span></button>';

function ayarEkrani() {
  const p = profil();
  cerceve({
    baslik: "Ayarlar", sekme: "ayar",
    html: '<h2 class="bolum">Profil</h2><div class="liste"><a class="ok aktif" href="#/r"><span class="profil">' + profilHarf(p) + '</span><span class="g">' + kacis(profilAd(p)) + "<small>" + (kayit.profiller.length > 1 ? kayit.profiller.length + " profil, değiştirmek için dokun" : "Bilgilerini doldur ya da ikinci okulunu ekle") + "</small></span></a></div>" +
      '<h2 class="bolum">Tema</h2><div class="temalar">' + TEMALAR.map(([t, ad]) => '<button data-is="tema" data-n="' + t + '" data-tema="' + gercekTema(t) + '" aria-pressed="' + (kayit.tema === t) + '"><span><b></b><b></b><b></b></span>' + ad + "</button>").join("") + "</div>" +
      '<h2 class="bolum">Görünen dersler</h2><p class="aciklama">Kapattıkların Programlar ve Ara bölümlerinden kalkar. Bu ayar yalnızca seçili profile uygulanır.</p><div class="liste">' +
      GRUPLAR.map(([g, ad]) => anahtarSatiri("grup", g, ad, !p.gizliGrup.includes(g))).join("") +
      '<a class="ok" href="#/s/dersler"><span class="g">Dersleri tek tek seç<small>' + (p.gizliDers.length ? p.gizliDers.length + " ders gizli" : "Gizli ders yok") + "</small></span></a></div>" +
      '<h2 class="bolum">Dosyalar</h2><div class="liste"><a class="ok" href="#/i"><span class="g">PDF\'lerim<small>Açtığın çalışma kâğıtları ve kitaplar</small></span></a></div>' +
      '<h2 class="bolum">Hakkında</h2>' +
      '<p class="kaynak">Veriler <a href="' + MEB + '/ogretim-programlari">tymm.meb.gov.tr</a> adresinden ' + ix.cekim.split("-").reverse().join(".") + " tarihinde alındı. Bu uygulama MEB'in resmî uygulaması değildir.</p>" +
      '<p class="kaynak">Din Kültürü, Kur\'an-ı Kerim, Arapça ve imam hatip meslek dersleri bu sitede yer almıyor. Onların programları <a href="https://mufredat.meb.gov.tr/Programlar.aspx">mufredat.meb.gov.tr</a> adresinde PDF olarak duruyor.</p>',
  });
}

function dersGizleEkrani() {
  const p = profil(), l = [...ix.dersler].sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
  cerceve({
    baslik: "Görünen dersler", alt: profilAd(p), geri: true, sekme: "ayar",
    html: [2, 3, 9, 11].map((k) => '<h2 class="bolum">' + ix.kademeler[k] + '</h2><div class="liste">' + l.filter((d) => d.kademe === k).map((d) =>
      anahtarSatiri("ders", d.id, d.ad, !p.gizliDers.includes(d.id), Object.keys(d.siniflar).every((s) => grupGizli(d, s)) ? "Grubu kapalı olduğu için zaten görünmüyor" : "")).join("") + "</div>").join(""),
  });
}

function profilEkrani() {
  cerceve({
    baslik: "Profiller", alt: "Her profilin dersleri ve ayarları ayrıdır", geri: true, sekme: "ayar",
    html: '<div class="liste">' + kayit.profiller.map((p) => {
      const aktif = p.id === kayit.aktif, bilgi = [p.okul && p.ogretmen, p.brans, p.sinif, p.derslerim.length + " ders"].filter(Boolean).join(" · ");
      return '<div class="ikili' + (aktif ? " aktif" : "") + '"><button data-is="profilsec" data-n="' + p.id + '" aria-pressed="' + aktif + '"><span class="profil">' + profilHarf(p) + '</span><span class="g">' + kacis(profilAd(p)) + (aktif ? ' <span class="kod">✓</span>' : "") + "<small>" + kacis(bilgi) + '</small></span></button><a href="#/r/' + p.id + '" aria-label="' + kacis(profilAd(p)) + ' profilini düzenle">' + KALEM + "</a></div>";
    }).join("") + '</div><button class="dugme dolu" data-is="profilekle">Yeni profil</button>',
  });
}

function profilDuzenle(id) {
  const p = kayit.profiller.find((x) => x.id === +id);
  const alan = (ad, etiket, ornek) => '<label class="alan"><span>' + etiket + '</span><input data-alan="' + ad + '" data-n="' + p.id + '" value="' + kacis(p[ad]) + '" placeholder="' + ornek + '" autocapitalize="words" autocomplete="off" maxlength="80"></label>';
  cerceve({
    baslik: "Profili düzenle", alt: "Yazdıkların kendiliğinden kaydedilir", geri: true, sekme: "ayar",
    html: alan("okul", "Okul adı", "Atatürk Ortaokulu") + alan("ogretmen", "Öğretmen adı", "Ad Soyad") + alan("brans", "Branş", "Fen Bilimleri") + alan("sinif", "Sınıf ve şubeler", "5-A, 5-B, 7-C") +
      '<div class="dugmeler">' + (p.id === kayit.aktif ? "" : '<button class="dugme dolu" data-is="profilsec" data-n="' + p.id + '">Bu profile geç</button>') +
      (kayit.profiller.length > 1 ? '<button class="dugme tehlike" data-is="profilsil" data-n="' + p.id + '">Profili sil</button>' : "") + "</div>",
  });
}

// ---- yönlendirme
const yigin = [], kaydirma = {};
async function yonlendir() {
  const yol = location.hash || "#/", geriMi = yigin.length > 1 && yigin[yigin.length - 2] === yol;
  if (geriMi) yigin.pop();
  else if (yigin[yigin.length - 1] !== yol) yigin.push(yol);
  const [, a, ...b] = yol.split("/").map(decodeURIComponent);
  if (a !== "m" && a !== "mt" && window.Android) Android.siteKapat();
  try {
    if (a === "p" && b[0]) sinifEkrani(b[0]);
    else if (a === "p") programEkrani();
    else if (a === "d") await dersEkrani(...b);
    else if (a === "u") await uniteEkrani(...b);
    else if (a === "h") await planHaftaEkrani(...b);
    else if (a === "m") await haftaMateryali(...b);
    else if (a === "mt") await uniteMateryali(...b);
    else if (a === "i") pdfListesi();
    else if (a === "a") await araEkrani();
    else if (a === "s" && b[0]) dersGizleEkrani();
    else if (a === "s") ayarEkrani();
    else if (a === "r" && b[0]) profilDuzenle(b[0]);
    else if (a === "r") profilEkrani();
    else await haftaEkrani();
  } catch (e) {
    console.error(e);
    cerceve({ baslik: "Açılamadı", geri: true, html: '<div class="bos"><h2>Bu sayfa açılamadı</h2><p>Geri dönüp yeniden dene.</p></div>' });
  }
  if (geriMi) scrollTo(0, kaydirma[yol] || 0);
  else if (!$("#hedef")) scrollTo(0, 0);
}
/** Kaydırma yerini bozmadan ekranı tazeler. */
async function tazele() { const y = scrollY; await yonlendir(); scrollTo(0, y); }

// Alt çubuk aşağı kaydırınca saklanır, yukarı kaydırınca ya da sayfa değişince geri gelir.
let sonY = 0;
const cubukSakla = (sakla) => $("#alt").classList.toggle("sakli", sakla);
addEventListener("scroll", () => {
  kaydirma[yigin[yigin.length - 1]] = scrollY;
  if (scrollY < 24) cubukSakla(false);
  else if (Math.abs(scrollY - sonY) < 10) return;
  else cubukSakla(scrollY > sonY);
  sonY = scrollY;
}, { passive: true });
addEventListener("hashchange", async () => { await yonlendir(); sonY = scrollY; cubukSakla(false); });
document.addEventListener("click", async (o) => {
  const e = o.target.closest("[data-is]");
  if (!e || e.tagName === "SELECT") return;
  const { is, k, n, h } = e.dataset;
  if (is === "geri") yigin.length > 1 ? history.back() : location.replace("#/p");
  else if (is === "hafta") { const l = takvimSirasi(); seciliYer = +n === simdikiYer(l) ? null : +n; await haftaEkrani(); scrollTo(0, 0); }
  else if (is === "derssec") { profil().secili = k; kaydet(); await haftaEkrani(); scrollTo(0, 0); }
  else if (is === "git") { yigin.pop(); location.replace(h); }
  else if (is === "isle") { isle(k, +n); await tazele(); }
  else if (is === "kopya") kopyala(metinler.get(k));
  else if (is === "kagityenile") kagitYukle(e.closest("[data-am]"));
  else if (is === "kagit") {
    document.querySelectorAll(".kagit[aria-busy]").forEach((x) => { x.removeAttribute("aria-busy"); x.querySelector(".durum").textContent = ""; });
    e.setAttribute("aria-busy", "true");
    e.querySelector(".durum").textContent = "PDF hazırlanıyor…";
    Android.pdfUret(AM_YOL + e.closest("[data-am]").dataset.am, k, n);
  } else if (is === "pdfac") Android.pdfAc(k);
  else if (is === "pdfsil") {
    if (!e.dataset.onay) { e.dataset.onay = 1; bildir("Silmek için yeniden dokun"); setTimeout(() => delete e.dataset.onay, 3000); return; }
    Android.pdfSil(k);
    bildir("Silindi");
    await tazele();
  }
  else if (is === "ekle") {
    profil().derslerim = cevir(profil().derslerim, k);
    if (benimMi(k)) profil().secili = k;
    kaydet();
    bildir(benimMi(k) ? "Derslerime eklendi" : "Derslerimden çıkarıldı");
    await tazele();
  } else if (is === "dersgizle") {
    profil().gizliDers = cevir(profil().gizliDers, +n);
    kaydet();
    bildir(profil().gizliDers.includes(+n) ? "Ders gizlendi, ayarlardan geri açabilirsin" : "Ders yeniden görünüyor");
    await tazele();
  } else if (is === "grup" || is === "ders") {
    const p = profil();
    if (is === "grup") p.gizliGrup = cevir(p.gizliGrup, n);
    else p.gizliDers = cevir(p.gizliDers, +n);
    kaydet();
    e.setAttribute("aria-checked", !(is === "grup" ? p.gizliGrup.includes(n) : p.gizliDers.includes(+n)));
  } else if (is === "tema") {
    kayit.tema = n;
    kaydet();
    temaUygula();
    document.querySelectorAll(".temalar button").forEach((b) => b.setAttribute("aria-pressed", b === e));
  } else if (is === "profilsec") {
    kayit.aktif = +n;
    kaydet();
    seciliYer = null;
    bildir(profilAd(profil()) + " seçildi");
    location.hash = "#/";
  } else if (is === "profilekle") {
    const id = Math.max(...kayit.profiller.map((p) => p.id)) + 1;
    kayit.profiller.push(bosProfil(id));
    kaydet();
    location.hash = "#/r/" + id;
  } else if (is === "profilsil") {
    if (!e.dataset.onay) { e.dataset.onay = 1; e.textContent = "Dersleri ve işaretleriyle silinsin mi? Onay için dokun"; return; }
    kayit.profiller = kayit.profiller.filter((p) => p.id !== +n);
    if (kayit.aktif === +n) kayit.aktif = kayit.profiller[0].id;
    kaydet();
    bildir("Profil silindi");
    history.back();
  }
});
// PDF bağlantıları okuyucuda adıyla açılsın; öbür bağlantıları uygulama içi tarayıcı açar.
document.addEventListener("click", (o) => {
  const a = o.target.closest("a[href]");
  if (!a || !window.Android || !/^https:.*\.pdf$/i.test(a.href)) return;
  o.preventDefault();
  const g = a.querySelector(".g"), ders = $("#ust h1").firstChild.textContent;
  Android.pdfIndirAc(a.href, g ? g.firstChild.textContent + ($("#ust small") ? " - " + $("#ust small").textContent.split(" · ").slice(0, 2).join(" ") : "") : ders + " öğretim programı", "MEB");
});
document.addEventListener("toggle", (o) => { if (o.target.open) o.target.querySelectorAll("[data-am]").forEach(kagitYukle); }, true);
document.addEventListener("change", (o) => {
  const e = o.target;
  if (e.dataset.is === "plansec") { yigin.pop(); location.replace(e.value); }
  else if (e.dataset.f) { araDurum[e.dataset.f] = e.value; if (e.dataset.f === "s") dersSuzgeci(); sonucYaz(); }
});
let araZaman;
document.addEventListener("input", (o) => {
  const { alan, n } = o.target.dataset;
  if (alan) { kayit.profiller.find((p) => p.id === +n)[alan] = o.target.value.trim(); kaydet(); return; }
  if (!o.target.classList.contains("ara")) return;
  araDurum.q = o.target.value;
  clearTimeout(araZaman);
  araZaman = setTimeout(sonucYaz, 120);
});
// Klavye açıkken yüzen çubuk yazı alanının üstüne binmesin.
addEventListener("resize", () => document.body.classList.toggle("klavye", document.activeElement.tagName === "INPUT" && innerHeight < screen.height * 0.65));
document.addEventListener("visibilitychange", () => { if (!document.hidden && ix && /^(#?\/?|#\/i)$/.test(location.hash)) tazele(); });

fetch("veri/index.json").then((y) => y.json()).then((v) => { ix = v; yonlendir(); });
