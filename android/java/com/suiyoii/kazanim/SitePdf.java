package com.suiyoii.kazanim;

import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.util.function.BiConsumer;

/**
 * Tarayıcıda üretilen PDF'leri yakalar. Bazı siteler PDF'i sunucudan vermez, sayfanın içinde oluşturup "indir" der;
 * WebView bunu kendiliğinden kaydedemez. Kanca, sitenin indirmeye çalıştığı PDF'i uygulamaya iletir.
 */
final class SitePdf {
    static final String KANCA = "(()=>{if(window.__kdKanca)return;const B=window.__kdKanca=new Map(),yap=URL.createObjectURL,tik=HTMLAnchorElement.prototype.click;"
            + "URL.createObjectURL=function(b){const u=yap.call(URL,b);if(b&&/pdf/.test(b.type)){B.set(u,b);window.__kdSayi=(window.__kdSayi||0)+1}return u};"
            + "window.__kdGonder=(u,ad)=>{const b=B.get(u);if(!b)return false;const r=new FileReader();"
            + "r.onload=()=>KazanimPdf.al(r.result.slice(r.result.indexOf(',')+1),ad||document.title);r.readAsDataURL(b);return true};"
            + "HTMLAnchorElement.prototype.click=function(){if(!window.__kdGonder(this.href,this.download))tik.call(this)}})()";

    private final BiConsumer<byte[], String> gelen;

    private SitePdf(BiConsumer<byte[], String> gelen) {
        this.gelen = gelen;
    }

    static void bagla(WebView w, BiConsumer<byte[], String> gelen) {
        w.addJavascriptInterface(new SitePdf(gelen), "KazanimPdf");
    }

    @JavascriptInterface
    public void al(String base64, String ad) {
        if (base64.length() < 80_000_000) {
            gelen.accept(Base64.decode(base64, Base64.DEFAULT), ad.replaceAll("(?i)\\.pdf$", ""));
        }
    }
}
