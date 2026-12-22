package com.suiyoii.kazanim;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.function.BooleanSupplier;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Açılan PDF'leri uygulamanın kendi klasöründe tutar; internet yokken de açılabilirler. */
final class PdfDepo {
    interface Ilerleme {
        void oldu(long inen, long toplam);
    }

    private static final String LISTE = "pdfler";

    private PdfDepo() {}

    static String anahtar(String kimlik) {
        try {
            StringBuilder s = new StringBuilder();
            for (byte b : MessageDigest.getInstance("SHA-1").digest(kimlik.getBytes(StandardCharsets.UTF_8))) {
                s.append(String.format("%02x", b));
            }
            return s.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    static File dosya(Context c, String anahtar) {
        if (!anahtar.matches("[0-9a-f]{40}")) {
            throw new IllegalArgumentException(anahtar);
        }
        File klasor = new File(c.getNoBackupFilesDir(), "pdf");
        klasor.mkdirs();
        return new File(klasor, anahtar + ".pdf");
    }

    static void kaydet(Context c, String anahtar, byte[] veri, String ad, String kaynak) throws IOException {
        if (veri.length < 5 || veri[0] != '%' || veri[1] != 'P' || veri[2] != 'D' || veri[3] != 'F') {
            throw new IOException("PDF değil");
        }
        File gecici = new File(dosya(c, anahtar).getPath() + ".yarim");
        try (FileOutputStream f = new FileOutputStream(gecici)) {
            f.write(veri);
        }
        tamamla(c, anahtar, gecici, ad, kaynak);
    }

    /** Dosyanın bayt cinsinden boyutu; sunucu söylemiyorsa -1. */
    static long boyut(String adres) throws IOException {
        HttpURLConnection b = (HttpURLConnection) new URL(adres).openConnection();
        b.setRequestMethod("HEAD");
        b.setConnectTimeout(20000);
        b.setReadTimeout(20000);
        try {
            return b.getResponseCode() == 200 ? b.getContentLengthLong() : -1;
        } finally {
            b.disconnect();
        }
    }

    static void indir(Context c, String anahtar, String adres, String ad, String kaynak, Ilerleme ilerleme, BooleanSupplier vazgec) throws IOException {
        File gecici = new File(dosya(c, anahtar).getPath() + ".yarim");
        HttpURLConnection b = (HttpURLConnection) new URL(adres).openConnection();
        b.setConnectTimeout(20000);
        b.setReadTimeout(30000);
        try {
            if (b.getResponseCode() != 200) {
                throw new IOException("HTTP " + b.getResponseCode());
            }
            long toplam = b.getContentLengthLong(), inen = 0, son = 0;
            if (toplam > gecici.getParentFile().getUsableSpace() - 50_000_000L) {
                throw new IOException("Telefonda yeterli yer yok");
            }
            try (InputStream g = b.getInputStream(); FileOutputStream f = new FileOutputStream(gecici)) {
                byte[] t = new byte[65536];
                for (int n; (n = g.read(t)) > 0; ) {
                    if (vazgec.getAsBoolean()) {
                        throw new IOException("Vazgeçildi");
                    }
                    if (inen == 0 && (n < 4 || t[0] != '%' || t[1] != 'P' || t[2] != 'D' || t[3] != 'F')) {
                        throw new IOException("Bu bağlantı PDF vermiyor");
                    }
                    f.write(t, 0, n);
                    inen += n;
                    if (inen - son > 200_000) {
                        son = inen;
                        ilerleme.oldu(inen, toplam);
                    }
                }
            }
            if (toplam > 0 && inen != toplam) {
                throw new IOException("İndirme yarım kaldı");
            }
            tamamla(c, anahtar, gecici, ad, kaynak);
        } finally {
            b.disconnect();
            gecici.delete();
        }
    }

    private static synchronized void tamamla(Context c, String anahtar, File gecici, String ad, String kaynak) throws IOException {
        File hedef = dosya(c, anahtar);
        if (!gecici.renameTo(hedef)) {
            throw new IOException("Dosya kaydedilemedi");
        }
        try {
            JSONArray yeni = new JSONArray();
            yeni.put(new JSONObject().put("k", anahtar).put("ad", ad).put("kaynak", kaynak).put("boyut", hedef.length()));
            JSONArray eski = liste(c);
            for (int i = 0; i < eski.length(); i++) {
                if (!anahtar.equals(eski.getJSONObject(i).getString("k"))) {
                    yeni.put(eski.getJSONObject(i));
                }
            }
            yaz(c, yeni);
        } catch (JSONException e) {
            throw new IOException(e);
        }
    }

    static synchronized JSONArray liste(Context c) {
        try {
            return new JSONArray(tercih(c).getString(LISTE, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    static String ad(Context c, String anahtar) {
        JSONArray l = liste(c);
        for (int i = 0; i < l.length(); i++) {
            JSONObject o = l.optJSONObject(i);
            if (o != null && anahtar.equals(o.optString("k"))) {
                return o.optString("ad");
            }
        }
        return "Belge";
    }

    static synchronized void sil(Context c, String anahtar) {
        dosya(c, anahtar).delete();
        JSONArray eski = liste(c), yeni = new JSONArray();
        for (int i = 0; i < eski.length(); i++) {
            if (!anahtar.equals(eski.optJSONObject(i).optString("k"))) {
                yeni.put(eski.optJSONObject(i));
            }
        }
        yaz(c, yeni);
    }

    /** Dosya adında kullanılamayan işaretleri ayıklar. */
    static String dosyaAdi(String ad) {
        String s = ad.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", " ").replaceAll("\\s+", " ").trim();
        return (s.isEmpty() ? "Belge" : s.length() > 90 ? s.substring(0, 90).trim() : s) + ".pdf";
    }

    private static void yaz(Context c, JSONArray l) {
        tercih(c).edit().putString(LISTE, l.toString()).apply();
    }

    private static SharedPreferences tercih(Context c) {
        return c.getSharedPreferences(LISTE, Context.MODE_PRIVATE);
    }
}
