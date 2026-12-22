package com.suiyoii.kazanim;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.IOException;
import org.json.JSONObject;

/**
 * Anında Materyal'in PDF'ini almak için sitenin kendi sayfasını arkada açar ve kullanıcının seçtiği kâğıdın
 * "PDF İndir" düğmesine basar. PDF'i site üretir; burada yalnızca ortaya çıkan dosya kaydedilir.
 */
class PdfUretici {
    interface Sonuc {
        /** anahtar null ise PDF alınamadı. */
        void bitti(String kimlik, String anahtar);
    }

    static final String SITE = "anindamateryal.com";
    private static final int SURE = 45000;

    private final Activity ekran;
    private final FrameLayout kok;
    private final Sonuc sonuc;
    private final Handler saat = new Handler(Looper.getMainLooper());
    private WebView web;
    private String yuklenen;
    private boolean hazir;
    private String kimlik, baslik;
    private final Runnable zamanAsimi = () -> bitir(null);

    PdfUretici(Activity ekran, FrameLayout kok, Sonuc sonuc) {
        this.ekran = ekran;
        this.kok = kok;
        this.sonuc = sonuc;
    }

    static String anahtar(String kimlik) {
        return PdfDepo.anahtar(SITE + ":" + kimlik);
    }

    void uret(String adres, String yeniKimlik, String yeniBaslik) {
        if (kimlik != null) {
            bitir(null);
        }
        if (!SITE.equals(Uri.parse(adres).getHost())) {
            return;
        }
        kimlik = yeniKimlik;
        baslik = yeniBaslik;
        saat.postDelayed(zamanAsimi, SURE);
        if (web == null) {
            kur();
        }
        if (adres.equals(yuklenen)) {
            if (hazir) {
                tikla();
            }
        } else {
            yuklenen = adres;
            hazir = false;
            web.loadUrl(adres);
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void kur() {
        web = new WebView(ekran);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        web.setFocusable(false);
        SitePdf.bagla(web, (veri, ad) -> {
            String k = kimlik;
            if (k == null) {
                return;
            }
            try {
                PdfDepo.kaydet(ekran, anahtar(k), veri, baslik, "Anında Materyal");
                saat.post(() -> bitir(anahtar(k)));
            } catch (IOException e) {
                saat.post(() -> bitir(null));
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView v, String adres) {
                hazir = true;
                v.evaluateJavascript(SitePdf.KANCA, null);
                if (kimlik != null) {
                    tikla();
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest i) {
                return !SITE.equals(i.getUrl().getHost());
            }
        });
        // Görünen sayfanın arkasında durur; tamamen gizlense tarayıcı sayfanın işlerini yavaşlatıyor.
        kok.addView(web, 0, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
    }

    private void tikla() {
        // Sayfa önce düğmeleri çalışmayan bir ilk görüntü gösteriyor; asıl uygulama yüklenene dek beklenir, tık boşa giderse yinelenir.
        web.evaluateJavascript("(()=>{clearInterval(window.__kdSaat);const k=" + JSONObject.quote(kimlik + "-download") + ",a=" + JSONObject.quote("PDF İndir: " + baslik)
                + ",ilk=window.__kdSayi||0;let n=0,tik=-99;window.__kdSaat=setInterval(()=>{n++;if((window.__kdSayi||0)>ilk)return clearInterval(window.__kdSaat);"
                + "if(!document.querySelector('#root[data-outcome-ready]')&&n<40||n-tik<28)return;"
                + "const b=[...document.querySelectorAll('button,a')],e=b.find(e=>(e.dataset.testid||'').endsWith(k))||b.find(e=>e.getAttribute('aria-label')===a);"
                + "if(e){tik=n;e.click()}},250)})()", null);
    }

    private void bitir(String anahtar) {
        if (kimlik == null) {
            return;
        }
        String k = kimlik;
        kimlik = null;
        saat.removeCallbacks(zamanAsimi);
        sonuc.bitti(k, anahtar);
    }

    /** Materyal ekranından çıkılınca arka sayfayı bırakır. */
    void kapat() {
        bitir(null);
        if (web != null) {
            kok.removeView(web);
            web.destroy();
            web = null;
            yuklenen = null;
        }
    }
}
