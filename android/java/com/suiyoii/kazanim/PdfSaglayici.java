package com.suiyoii.kazanim;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** Paylaşılan PDF'i yalnızca izin verilen uygulamaya, salt okunur açar. */
public class PdfSaglayici extends ContentProvider {
    static Uri adres(String anahtar, String ad) {
        return new Uri.Builder().scheme("content").authority("com.suiyoii.kazanim.pdf").appendPath(anahtar).appendPath(PdfDepo.dosyaAdi(ad)).build();
    }

    private File dosya(Uri u) {
        Context c = getContext();
        return PdfDepo.dosya(c, u.getPathSegments().get(0));
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri u, String kip) throws FileNotFoundException {
        return ParcelFileDescriptor.open(dosya(u), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri u, String[] sutunlar, String secim, String[] degerler, String sira) {
        MatrixCursor c = new MatrixCursor(new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        c.addRow(new Object[] {u.getLastPathSegment(), dosya(u).length()});
        return c;
    }

    @Override
    public String getType(Uri u) {
        return "application/pdf";
    }

    @Override
    public Uri insert(Uri u, ContentValues v) {
        throw new UnsupportedOperationException();
    }

    @Override
    public int delete(Uri u, String s, String[] d) {
        throw new UnsupportedOperationException();
    }

    @Override
    public int update(Uri u, ContentValues v, String s, String[] d) {
        throw new UnsupportedOperationException();
    }
}
