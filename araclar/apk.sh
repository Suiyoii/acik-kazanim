#!/usr/bin/env bash
# Uygulamayı Gradle'sız derleyip imzalar: araclar/apk.sh [--hata-ayikla]
# JAVA_HOME ve ANDROID_HOME tanımlı olmalı (Android build-tools 36.1.0, platforms/android-36).
set -euo pipefail
cd "$(dirname "$0")/.."

SURUM_KODU=8
SURUM_ADI=0.1.0-beta
D=derleme
BAT=""; EXE=""
case "$(uname -s)" in
  MINGW*|MSYS*) BAT=.bat; EXE=.exe; ANDROID_HOME="$(cygpath -m "$ANDROID_HOME")"; JAVA_HOME="$(cygpath -m "$JAVA_HOME")"; export JAVA_HOME ;;
esac
BT="$ANDROID_HOME/build-tools/36.1.0"
PLATFORM="$ANDROID_HOME/platforms/android-36/android.jar"

rm -rf "$D" && mkdir -p "$D/sinif" "$D/dex"
"$BT/aapt2$EXE" compile --dir android/res -o "$D/res.zip"
"$BT/aapt2$EXE" link -o "$D/ham.apk" -I "$PLATFORM" --manifest android/AndroidManifest.xml --java "$D/kaynak" \
  --version-code "$SURUM_KODU" --version-name "$SURUM_ADI" ${1:+--debug-mode} "$D/res.zip"
"$JAVA_HOME/bin/javac" -nowarn -encoding UTF-8 -source 17 -target 17 -classpath "$PLATFORM" -d "$D/sinif" android/java/com/suiyoii/kazanim/*.java "$D"/kaynak/com/suiyoii/kazanim/R.java
"$BT/d8$BAT" --release --min-api 26 --lib "$PLATFORM" --output "$D/dex" "$D"/sinif/com/suiyoii/kazanim/*.class
# Sayfaları aapt2 -A ile eklemek Windows'ta yolları ters bölüyle yazıyor ve Android dosyaları bulamıyor.
cp -r uygulama "$D/assets"
"$JAVA_HOME/bin/jar" ufM "$D/ham.apk" -C "$D/dex" classes.dex -C "$D" assets
"$BT/zipalign$EXE" -f 4 "$D/ham.apk" "$D/hizali.apk"

# Güncellemelerin eski sürümün üstüne kurulabilmesi için hep aynı anahtar kullanılmalı.
if [ ! -f android/imza.keystore ]; then
  python -c "import secrets; print(secrets.token_hex(16), end='')" > android/imza.parola
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore android/imza.keystore -storepass:file android/imza.parola -alias kazanim \
    -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Kazanim Defteri"
fi
"$BT/apksigner$BAT" sign --ks android/imza.keystore --ks-pass file:android/imza.parola --out "kazanim-defteri-$SURUM_ADI.apk" "$D/hizali.apk"
rm -f "kazanim-defteri-$SURUM_ADI.apk.idsig"
ls -la "kazanim-defteri-$SURUM_ADI.apk"
