# Geliştirme

| Klasör | İçinde ne var? |
| --- | --- |
| `uygulama/` | Ekranlar ve derlenmiş veri (`veri/`). Hazır arayüz kütüphanesi kullanılmıyor. |
| `android/` | WebView kabuğu, PDF okuyucu ve uygulama içi tarayıcı |
| `araclar/` | Veriyi indiren ve dönüştüren Python betikleri, APK derleme betiği |

## APK'yı derlemek

JDK 21, Python ve Android SDK (build-tools 36.1.0, platforms/android-36) gerekir. Gradle kullanılmıyor. Windows'ta Git Bash ile denendi.

```bash
export JAVA_HOME=/jdk/yolu ANDROID_HOME=/sdk/yolu
bash araclar/apk.sh
```

İlk derlemede `android/imza.keystore` ve `android/imza.parola` üretilir. Bunları yedekle ve paylaşma: kaybolursa yeni sürüm eskisinin üstüne kurulamaz. Kendi derlediğin APK farklı bir anahtarla imzalandığı için buradaki sürümün üstüne kurulmaz.

## Veriyi yenilemek

MEB yeni yıllık planları yayımlayınca `araclar/derle.py` içindeki `OGRETIM_YILI` değerini, `araclar/apk.sh` içindeki sürüm bilgilerini güncelle, sonra:

```bash
pip install beautifulsoup4 lxml openpyxl xlrd
python araclar/indir.py ham
python araclar/derle.py ham uygulama/veri
python araclar/materyal.py ham uygulama/veri
```

`derle.py` okuyamadığı ya da şüpheli bulduğu yerleri `ham/uyari.txt` dosyasına yazar.
