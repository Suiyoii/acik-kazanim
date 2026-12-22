package com.suiyoii.kazanim;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.pm.ApplicationInfo;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Map;
import org.json.JSONObject;

/** APK içindeki sayfaları gösterir. İnternet yalnızca materyal ve dış bağlantılar için kullanılır. */
public class AnaEkran extends Activity {
    private static final String SUNUCU = "uygulama.yerel";
    private static final Map<String, String> TURLER = Map.of(
            "html", "text/html", "css", "text/css", "js", "text/javascript", "json", "application/json",
            "webp", "image/webp", "png", "image/png", "jpg", "image/jpeg", "jpeg", "image/jpeg", "gif", "image/gif");

    private WebView web;
    private FrameLayout kok;
    private PdfUretici uretici;

    @Override
    protected void onCreate(Bundle durum) {
        super.onCreate(durum);
        kok = new FrameLayout(this);
        web = new WebView(this);
        web.setBackgroundColor(0);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.addJavascriptInterface(new Kopru(), "Android");
        web.setWebViewClient(new Istemci());
        kok.addView(web);
        setContentView(kok);
        SharedPreferences tercih = Arayuz.tercih(this);
        if (tercih.contains("zemin")) {
            Arayuz.temaUygula(this, kok, tercih.getInt("zemin", 0), tercih.getBoolean("koyu", false));
        }
        Arayuz.kenarBosluklari(kok);
        uretici = new PdfUretici(this, kok, (kimlik, anahtar) -> {
            js("pdfBitti", kimlik, anahtar != null);
            if (anahtar != null) {
                PdfEkran.dosyaAc(this, anahtar);
            }
        });
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        if (durum == null || web.restoreState(durum) == null) {
            web.loadUrl("https://" + SUNUCU + "/index.html");
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle durum) {
        super.onSaveInstanceState(durum);
        web.saveState(durum);
    }

    @Override
    protected void onDestroy() {
        uretici.kapat();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    private void js(String islev, Object... degerler) {
        StringBuilder s = new StringBuilder(islev).append('(');
        for (int i = 0; i < degerler.length; i++) {
            Object o = degerler[i];
            s.append(i == 0 ? "" : ",").append(o instanceof String ? JSONObject.quote((String) o) : String.valueOf(o));
        }
        web.evaluateJavascript(s.append(')').toString(), null);
    }

    private class Kopru {
        @JavascriptInterface
        public void tema(String zemin, boolean koyu) {
            int renk = Color.parseColor(zemin);
            Arayuz.tercih(AnaEkran.this).edit().putInt("zemin", renk).putBoolean("koyu", koyu).apply();
            runOnUiThread(() -> Arayuz.temaUygula(AnaEkran.this, kok, renk, koyu));
        }

        /** Anında Materyal'in kazanım sayfasını getirir; sonuç sayfadaki yanit(no, metin) işlevine gider. */
        @JavascriptInterface
        public void sayfaGetir(int no, String adres) {
            if (!PdfUretici.SITE.equals(Uri.parse(adres).getHost())) {
                return;
            }
            new Thread(() -> {
                String metin = null;
                try {
                    HttpURLConnection b = (HttpURLConnection) new URL(adres).openConnection();
                    b.setConnectTimeout(15000);
                    b.setReadTimeout(20000);
                    try (InputStream g = b.getInputStream()) {
                        ByteArrayOutputStream c = new ByteArrayOutputStream();
                        byte[] t = new byte[16384];
                        for (int n; (n = g.read(t)) > 0 && c.size() < 4_000_000; ) {
                            c.write(t, 0, n);
                        }
                        metin = c.toString("UTF-8");
                    } finally {
                        b.disconnect();
                    }
                } catch (IOException e) {
                    // metin null kalır, sayfa hata gösterir
                }
                String sonuc = metin;
                runOnUiThread(() -> js("yanit", no, sonuc));
            }).start();
        }

        @JavascriptInterface
        public void pdfUret(String adres, String kimlik, String baslik) {
            runOnUiThread(() -> {
                String k = PdfUretici.anahtar(kimlik);
                if (PdfDepo.dosya(AnaEkran.this, k).exists()) {
                    js("pdfBitti", kimlik, true);
                    PdfEkran.dosyaAc(AnaEkran.this, k);
                } else {
                    uretici.uret(adres, kimlik, baslik);
                }
            });
        }

        @JavascriptInterface
        public void siteKapat() {
            runOnUiThread(uretici::kapat);
        }

        @JavascriptInterface
        public String pdfListe() {
            return PdfDepo.liste(AnaEkran.this).toString();
        }

        @JavascriptInterface
        public void pdfAc(String anahtar) {
            runOnUiThread(() -> PdfEkran.dosyaAc(AnaEkran.this, anahtar));
        }

        @JavascriptInterface
        public void pdfIndirAc(String adres, String ad, String kaynak) {
            runOnUiThread(() -> PdfEkran.adresAc(AnaEkran.this, adres, ad, kaynak));
        }

        @JavascriptInterface
        public void pdfSil(String anahtar) {
            PdfDepo.sil(AnaEkran.this, anahtar);
        }

        @JavascriptInterface
        public void kopyala(String metin) {
            runOnUiThread(() -> getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Kazanım", metin)));
        }
    }

    private class Istemci extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest istek) {
            Uri u = istek.getUrl();
            if (SUNUCU.equals(u.getHost())) {
                String yol = u.getPath().substring(1);
                String tur = TURLER.get(yol.substring(yol.lastIndexOf('.') + 1));
                try {
                    if (tur != null) {
                        return new WebResourceResponse(tur, "utf-8", getAssets().open(yol));
                    }
                } catch (IOException e) {
                    // aşağıda 404 döner
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest istek) {
            if (SUNUCU.equals(istek.getUrl().getHost())) {
                return false;
            }
            SiteEkran.ac(AnaEkran.this, istek.getUrl().toString());
            return true;
        }
    }
}
