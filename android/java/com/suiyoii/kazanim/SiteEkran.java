package com.suiyoii.kazanim;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.URLUtil;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import java.io.IOException;

/** Dış siteleri uygulamadan çıkmadan gösterir; sitenin verdiği PDF'ler uygulamanın okuyucusunda açılır. */
public class SiteEkran extends Activity {
    private WebView web;

    static void ac(Context c, String adres) {
        c.startActivity(new Intent(c, SiteEkran.class).setData(Uri.parse(adres)));
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle durum) {
        super.onCreate(durum);
        LinearLayout kok = Arayuz.ekran(this);
        TextView[] b = Arayuz.ustCubuk(this, kok, R.drawable.kapat, Arayuz.dugme(this, R.drawable.tarayici, "Tarayıcıda aç", v -> tarayicidaAc()));
        ProgressBar cubuk = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        kok.addView(cubuk, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, Arayuz.dp(this, 3)));
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setLoadWithOverviewMode(true);
        web.getSettings().setUseWideViewPort(true);
        web.getSettings().setBuiltInZoomControls(true);
        web.getSettings().setDisplayZoomControls(false);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        SitePdf.bagla(web, (veri, ad) -> {
            String k = PdfDepo.anahtar("site:" + ad + ":" + java.util.Arrays.hashCode(veri));
            try {
                PdfDepo.kaydet(this, k, veri, ad, b[1].getText().toString());
                runOnUiThread(() -> PdfEkran.dosyaAc(this, k));
            } catch (IOException e) {
                runOnUiThread(() -> Toast.makeText(this, "PDF açılamadı", Toast.LENGTH_LONG).show());
            }
        });
        web.setDownloadListener((adres, ajan, yerlesim, tur, boy) -> {
            if (adres.startsWith("blob:")) {
                web.evaluateJavascript("window.__kdGonder&&__kdGonder(" + org.json.JSONObject.quote(adres) + ")", null);
            } else if (adres.startsWith("https:") && ("application/pdf".equals(tur) || adres.toLowerCase().contains(".pdf"))) {
                PdfEkran.adresAc(this, adres, URLUtil.guessFileName(adres, yerlesim, "application/pdf").replaceAll("(?i)\\.pdf$", ""), Uri.parse(adres).getHost());
            } else {
                tarayicidaAc();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView v, int n) {
                cubuk.setProgress(n);
                cubuk.setVisibility(n < 100 ? View.VISIBLE : View.INVISIBLE);
            }

            @Override
            public void onReceivedTitle(WebView v, String t) {
                b[0].setText(t);
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView v, String adres, Bitmap simge) {
                b[1].setText(Uri.parse(adres).getHost());
            }

            @Override
            public void onPageFinished(WebView v, String adres) {
                v.evaluateJavascript(SitePdf.KANCA, null);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest i) {
                String s = i.getUrl().getScheme();
                return !"https".equals(s) && !"http".equals(s);
            }
        });
        kok.addView(web, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
        if (durum == null || web.restoreState(durum) == null) {
            web.loadUrl(getIntent().getDataString());
        }
    }

    private void tarayicidaAc() {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(web.getUrl() == null ? getIntent().getDataString() : web.getUrl())));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "Telefonda tarayıcı yok", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle durum) {
        super.onSaveInstanceState(durum);
        web.saveState(durum);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
