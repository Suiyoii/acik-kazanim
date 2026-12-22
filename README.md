<div align="center">

<img src="gorseller/simge.png" width="112" alt="Açık Kazanım simgesi">

# Açık Kazanım

**Öğretmenler için, reklamsız ve ücretsiz bir Android uygulaması.**
MEB kazanımları ve yıllık planlar cebinde, haftanın kazanımı her zaman hazır.

![Sürüm](https://img.shields.io/badge/s%C3%BCr%C3%BCm-0.1.1%20beta-1f5fbf)
![Android](https://img.shields.io/badge/Android-8.0%2B-1f5fbf)
![Lisans](https://img.shields.io/badge/lisans-GPL--3.0-1f5fbf)

[**APK'yı indir**](../../releases)

<img src="gorseller/bu-hafta.png" width="23%" alt="Bu hafta ekranı">
<img src="gorseller/yillik-plan.png" width="23%" alt="Yıllık plan ve tatiller">
<img src="gorseller/materyaller.png" width="23%" alt="Kazanıma göre materyaller">
<img src="gorseller/koyu-tema.png" width="23%" alt="Koyu tema">

</div>

> [!NOTE]
> Bu bir beta sürümüdür ve MEB'in resmî uygulaması değildir. Şimdiye kadar Samsung Galaxy S24 FE telefonda ve Android 16 emülatöründe denendi, başka cihazlarda sorun çıkabilir. Resmî işlerde MEB'in kendi belgelerini esas alın.

## Neler yapıyor?

- **Bu hafta:** Hangi eğitim haftasında olduğunu bulur, derslerinin o haftaki kazanımlarını açıklamalarıyla gösterir. İşlediğin haftayı işaretlersin, kaldığın yeri hatırlatır.
- **Programlar ve planlar:** Türkiye Yüzyılı Maarif Modeli'nden 112 ders ile MEB'in 2026-2027 yıllık planları. Ara tatiller ve sömestr haftaların arasında.
- **Eski ve yeni program birlikte:** Henüz geçiş yapmamış sınıflarda eski program gösterilir, geçiş yılı gelince uygulama kendiliğinden yenisine döner.
- **Arama:** 11.000'den fazla kazanımda kelime ya da kodla arama.
- **Materyaller:** Kazanıma uygun çalışma kâğıtları, mini testler ve MEB kaynakları uygulamanın içinde açılır.
- **PDF okuyucu:** Yakınlaştırma, indirme, yazdırma ve paylaşma. Açtığın PDF'ler internetsiz de açılır.
- **Profiller:** İki okulda çalışanlar için ayrı dersler, işaretler ve ayarlar.
- **12 tema seçeneği:** Açık, koyu, OLED siyah, Catppuccin, Nord, Gruvbox, Dracula ve diğerleri.

Programlar, planlar ve arama internetsiz çalışır. İnternet yalnızca materyaller ve dış bağlantılar için kullanılır. Uygulama hesap istemez, reklam ya da izleme kodu içermez. Derslerin ve işaretlerin telefonunda durur; Android yedeklemen açıksa Google hesabındaki yedeğe de girer. Materyal için açtığın sitelerin kendi çerez ve gizlilik kuralları geçerlidir.

<div align="center">
<img src="gorseller/temalar.png" width="23%" alt="Dersin temaları">
<img src="gorseller/arama.png" width="23%" alt="Kazanım arama">
<img src="gorseller/pdf-okuyucu.png" width="23%" alt="PDF okuyucu">
<img src="gorseller/ayarlar.png" width="23%" alt="Ayarlar ve temalar">
</div>

## Kurulum

1. [Sürümler](../../releases) sayfasından `.apk` dosyasını telefonuna indir.
2. Dosyayı aç. Android "bilinmeyen kaynak" uyarısı verirse izin ver.
3. **Programlar** bölümünden derslerini bul, **Derslerime ekle**'ye dokun.

## Bilinen eksikler

- Din Kültürü, Kur'an-ı Kerim, Arapça ve imam hatip meslek dersleri yok. MEB bunları ayrı bir sitede PDF olarak yayımlıyor.
- Lisede kazanıma özel çalışma kâğıdı yok, yalnızca ders düzeyinde MEB kaynakları var.
- 5 ve 6. sınıf İngilizcenin bazı haftalarında iki kazanım aynı kutuda görünebilir.
- 2027-2028 yıllık planları MEB yayımladıktan sonra yeni bir sürümle eklenecek.

Hatalı bir kazanım ya da plan görürsen dersi, sınıfı ve haftayı yazarak [bildirebilirsin](../../issues). Kodu kurcalamak ya da APK'yı kendin derlemek istersen [GELISTIRME.md](GELISTIRME.md) dosyasına bak.

## Kaynaklar ve lisans

Uygulamanın kodu [GNU GPL v3](LICENSE) ile lisanslıdır: kullanabilir, değiştirebilir ve paylaşabilirsin. Değiştirdiğin sürümü dağıtırsan onun kodunu da aynı lisansla açman gerekir.

Bu lisans aşağıdaki içerikleri kapsamaz, hakları sahiplerine aittir:

- Öğretim programları, yıllık planlar ve kitaplar: [T.C. Millî Eğitim Bakanlığı](https://tymm.meb.gov.tr). `uygulama/veri/` klasöründeki metin ve görseller buradan derlendi.
- Çalışma kâğıtları: [Anında Materyal](https://anindamateryal.com). Dosyalar bu depoda bulunmaz, istek üzerine siteden açılır.
- Mini testler: [Kazanım Soruları](https://www.kazanimsorulari.com)

Bu projenin adı geçen kurum ve sitelerle bir bağı yoktur. İçeriğinizle ilgili bir isteğiniz varsa [issue açın](../../issues).
