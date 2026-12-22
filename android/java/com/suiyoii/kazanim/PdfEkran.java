package com.suiyoii.kazanim;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.InsetDrawable;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/** Uygulama içi PDF okuyucu: kayıtlı dosyayı açar ya da verilen adresten önce indirir. */
public class PdfEkran extends Activity {
    private static final int KAYIT_YERI = 1;
    private static final long SORMA_SINIRI = 50L << 20;

    private String anahtar, ad;
    private PdfGorunum gorunum;
    private FrameLayout govde;
    private TextView altSatir;
    private View[] islemler;
    private volatile boolean kapandi;

    static void dosyaAc(Context c, String anahtar) {
        c.startActivity(new Intent(c, PdfEkran.class).putExtra("k", anahtar).putExtra("ad", PdfDepo.ad(c, anahtar)));
    }

    static void adresAc(Context c, String adres, String ad, String kaynak) {
        c.startActivity(new Intent(c, PdfEkran.class).putExtra("k", PdfDepo.anahtar(adres)).putExtra("adres", adres).putExtra("ad", ad).putExtra("kaynak", kaynak));
    }

    @Override
    protected void onCreate(Bundle durum) {
        super.onCreate(durum);
        anahtar = getIntent().getStringExtra("k");
        ad = getIntent().getStringExtra("ad");
        LinearLayout kok = Arayuz.ekran(this);
        islemler = new View[] {
            Arayuz.dugme(this, R.drawable.indir, "Telefona indir", v -> telefonaIndir()),
            Arayuz.dugme(this, R.drawable.yazdir, "Yazdır", v -> yazdir()),
            Arayuz.dugme(this, R.drawable.paylas, "Paylaş", v -> paylas()),
        };
        TextView[] b = Arayuz.ustCubuk(this, kok, R.drawable.geri, islemler);
        b[0].setText(ad);
        altSatir = b[1];
        islemGoster(false);
        govde = new FrameLayout(this);
        kok.addView(govde, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
        if (PdfDepo.dosya(this, anahtar).exists()) {
            goster();
        } else if (getIntent().hasExtra("adres")) {
            indirmeyeBasla();
        } else {
            hata("Bu PDF artık telefonda yok.", null);
        }
    }

    private void islemGoster(boolean acik) {
        for (View v : islemler) {
            v.setVisibility(acik ? View.VISIBLE : View.GONE);
        }
    }

    private boolean mobilVeri() {
        ConnectivityManager b = getSystemService(ConnectivityManager.class);
        NetworkCapabilities n = b.getNetworkCapabilities(b.getActiveNetwork());
        return n != null && n.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) && !n.hasTransport(NetworkCapabilities.TRANSPORT_WIFI);
    }

    /** Mobil veride 50 MB'tan büyük ya da boyutu bilinmeyen dosyalar için önce sorar. */
    private void indirmeyeBasla() {
        if (!mobilVeri()) {
            indir();
            return;
        }
        TextView yazi = Arayuz.metin(this, 15);
        yazi.setGravity(Gravity.CENTER);
        yazi.setText("Dosya boyutuna bakılıyor…");
        ortaKutu().addView(yazi);
        String adres = getIntent().getStringExtra("adres");
        new Thread(() -> {
            long boyut;
            try {
                boyut = PdfDepo.boyut(adres);
            } catch (IOException e) {
                runOnUiThread(() -> hata("PDF indirilemedi. İnternet bağlantını kontrol et.", this::indirmeyeBasla));
                return;
            }
            runOnUiThread(() -> {
                if (kapandi) {
                    return;
                }
                if (boyut >= 0 && boyut <= SORMA_SINIRI) {
                    indir();
                } else {
                    sor(boyut);
                }
            });
        }).start();
    }

    private void sor(long boyut) {
        LinearLayout k = ortaKutu();
        k.addView(aciklama("Mobil veri kullanıyorsun. " + (boyut < 0 ? "Bu PDF'in boyutu bilinmiyor, büyük olabilir." : "Bu PDF " + Math.round(boyut / 1048576f) + " MB.") + " Yine de indirilsin mi?"));
        LinearLayout d = new LinearLayout(this);
        d.addView(yaziliDugme("Vazgeç", false, this::finish));
        d.addView(yaziliDugme("İndir", true, this::indir));
        k.addView(d, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
    }

    private TextView aciklama(String metin) {
        TextView t = Arayuz.metin(this, 16);
        t.setSingleLine(false);
        t.setGravity(Gravity.CENTER);
        t.setPadding(Arayuz.dp(this, 32), 0, Arayuz.dp(this, 32), Arayuz.dp(this, 16));
        t.setText(metin);
        return t;
    }

    private Button yaziliDugme(String ad, boolean dolu, Runnable is) {
        Button b = new Button(this);
        int yazi = Arayuz.yazi(this), bosluk = Arayuz.dp(this, 6);
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(Arayuz.dp(this, 10));
        g.setColor(dolu ? yazi : Color.TRANSPARENT);
        g.setStroke(Arayuz.dp(this, 1), yazi);
        b.setBackground(new InsetDrawable(g, bosluk, 0, bosluk, 0));
        b.setStateListAnimator(null);
        b.setTextColor(dolu ? Arayuz.zemin(this) : yazi);
        b.setText(ad);
        b.setAllCaps(false);
        b.setPadding(Arayuz.dp(this, 26), 0, Arayuz.dp(this, 26), 0);
        b.setOnClickListener(v -> is.run());
        return b;
    }

    private void indir() {
        String adres = getIntent().getStringExtra("adres"), kaynak = getIntent().getStringExtra("kaynak");
        LinearLayout k = ortaKutu();
        ProgressBar cubuk = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        cubuk.setIndeterminate(true);
        TextView yazi = Arayuz.metin(this, 15);
        yazi.setGravity(Gravity.CENTER);
        yazi.setText("PDF indiriliyor…");
        k.addView(cubuk, new LinearLayout.LayoutParams(Arayuz.dp(this, 240), LinearLayout.LayoutParams.WRAP_CONTENT));
        k.addView(yazi);
        new Thread(() -> {
            try {
                PdfDepo.indir(this, anahtar, adres, ad, kaynak == null ? "" : kaynak, (inen, toplam) -> runOnUiThread(() -> {
                    if (toplam > 0) {
                        cubuk.setIndeterminate(false);
                        cubuk.setProgress((int) (inen * 100 / toplam));
                    }
                    yazi.setText("PDF indiriliyor: " + (inen >> 20) + (toplam > 0 ? " / " + Math.max(1, toplam >> 20) : "") + " MB");
                }), () -> kapandi);
                runOnUiThread(this::goster);
            } catch (IOException e) {
                boolean bizden = e.getMessage() != null && e.getMessage().matches("(Telefonda|Bu bağlantı|İndirme).*");
                runOnUiThread(() -> hata(bizden ? e.getMessage() + "." : "PDF indirilemedi. İnternet bağlantını kontrol et.", this::indirmeyeBasla));
            }
        }).start();
    }

    private void goster() {
        if (kapandi) {
            return;
        }
        govde.removeAllViews();
        gorunum = new PdfGorunum(this);
        govde.addView(gorunum);
        gorunum.ac(PdfDepo.dosya(this, anahtar), n -> {
            if (n == null) {
                hata("Bu PDF açılamadı.", null);
            } else {
                islemGoster(true);
            }
        }, (s, n) -> altSatir.setText("Sayfa " + s + " / " + n));
    }

    private LinearLayout ortaKutu() {
        govde.removeAllViews();
        LinearLayout k = new LinearLayout(this);
        k.setOrientation(LinearLayout.VERTICAL);
        k.setGravity(Gravity.CENTER);
        govde.addView(k);
        return k;
    }

    private void hata(String metin, Runnable yeniden) {
        LinearLayout k = ortaKutu();
        k.addView(aciklama(metin));
        if (yeniden != null) {
            k.addView(yaziliDugme("Yeniden dene", true, yeniden), new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        }
    }

    private static void kopyala(File kaynak, OutputStream hedef) throws IOException {
        try (InputStream g = new FileInputStream(kaynak); OutputStream c = hedef) {
            byte[] t = new byte[65536];
            for (int n; (n = g.read(t)) > 0; ) {
                c.write(t, 0, n);
            }
        }
    }

    @SuppressWarnings("deprecation")
    private void telefonaIndir() {
        if (Build.VERSION.SDK_INT < 29) {
            startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/pdf")
                    .putExtra(Intent.EXTRA_TITLE, PdfDepo.dosyaAdi(ad)), KAYIT_YERI);
            return;
        }
        new Thread(() -> {
            ContentValues v = new ContentValues();
            v.put(MediaStore.Downloads.DISPLAY_NAME, PdfDepo.dosyaAdi(ad));
            v.put(MediaStore.Downloads.MIME_TYPE, "application/pdf");
            v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Kazanım Defteri");
            v.put(MediaStore.Downloads.IS_PENDING, 1);
            Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            try {
                kopyala(PdfDepo.dosya(this, anahtar), getContentResolver().openOutputStream(u));
                v.clear();
                v.put(MediaStore.Downloads.IS_PENDING, 0);
                getContentResolver().update(u, v, null, null);
                bildir("İndirilenler / Kazanım Defteri klasörüne kaydedildi");
            } catch (IOException | RuntimeException e) {
                if (u != null) {
                    getContentResolver().delete(u, null, null);
                }
                bildir("Kaydedilemedi");
            }
        }).start();
    }

    @Override
    protected void onActivityResult(int istek, int sonuc, Intent veri) {
        super.onActivityResult(istek, sonuc, veri);
        if (istek == KAYIT_YERI && sonuc == RESULT_OK && veri != null) {
            try {
                kopyala(PdfDepo.dosya(this, anahtar), getContentResolver().openOutputStream(veri.getData()));
                bildir("Kaydedildi");
            } catch (IOException e) {
                bildir("Kaydedilemedi");
            }
        }
    }

    private void bildir(String m) {
        runOnUiThread(() -> Toast.makeText(this, m, Toast.LENGTH_LONG).show());
    }

    private void paylas() {
        Uri u = PdfSaglayici.adres(anahtar, ad);
        Intent i = new Intent(Intent.ACTION_SEND).setType("application/pdf").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        i.setClipData(ClipData.newRawUri(ad, u));
        startActivity(Intent.createChooser(i, null));
    }

    private void yazdir() {
        File dosya = PdfDepo.dosya(this, anahtar);
        getSystemService(PrintManager.class).print(ad, new PrintDocumentAdapter() {
            @Override
            public void onLayout(PrintAttributes eski, PrintAttributes yeni, CancellationSignal iptal, LayoutResultCallback cevap, Bundle ek) {
                cevap.onLayoutFinished(new PrintDocumentInfo.Builder(PdfDepo.dosyaAdi(ad)).setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT).build(), !yeni.equals(eski));
            }

            @Override
            public void onWrite(PageRange[] sayfalar, ParcelFileDescriptor hedef, CancellationSignal iptal, WriteResultCallback cevap) {
                try {
                    kopyala(dosya, new FileOutputStream(hedef.getFileDescriptor()));
                    cevap.onWriteFinished(new PageRange[] {PageRange.ALL_PAGES});
                } catch (IOException e) {
                    cevap.onWriteFailed(null);
                }
            }
        }, null);
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        kapandi = true;
        if (gorunum != null) {
            gorunum.kapat();
        }
    }
}
