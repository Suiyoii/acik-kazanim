package com.suiyoii.kazanim;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;
import android.util.LruCache;
import android.view.GestureDetector;
import android.view.MotionEvent;
import android.view.ScaleGestureDetector;
import android.view.View;
import android.widget.OverScroller;
import java.io.File;
import java.io.IOException;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.BiConsumer;

/** PDF sayfalarını alt alta gösterir; kaydırma, iki parmakla ve çift dokunarak yakınlaştırma. */
class PdfGorunum extends View {
    private static final float EN_BUYUK = 6f;

    private final ExecutorService isci = Executors.newSingleThreadExecutor();
    private final Paint boya = new Paint(Paint.FILTER_BITMAP_FLAG);
    private final OverScroller kaydirici;
    private final GestureDetector hareket;
    private final ScaleGestureDetector yakinlik;
    private final int bosluk;
    private final LruCache<Integer, Bitmap> sayfalar;
    private final Set<Integer> istenen = new HashSet<>();
    private final Runnable netlestir = this::netCiz;

    private PdfRenderer pdf;
    private float[] oran;
    private float[] ust;
    private float boy;
    private float olcek = 1, x, y;
    private Bitmap net;
    private float netOlcek, netX, netY;
    private int sonSayfa = -1;
    private BiConsumer<Integer, Integer> sayfaDegisti;

    PdfGorunum(Context c) {
        super(c);
        bosluk = Arayuz.dp(c, 8);
        kaydirici = new OverScroller(c);
        sayfalar = new LruCache<Integer, Bitmap>((int) Math.min(Runtime.getRuntime().maxMemory() / 4, 96L << 20)) {
            @Override
            protected int sizeOf(Integer k, Bitmap b) {
                return b.getByteCount();
            }
        };
        hareket = new GestureDetector(c, new GestureDetector.SimpleOnGestureListener() {
            @Override
            public boolean onDown(MotionEvent e) {
                kaydirici.forceFinished(true);
                return true;
            }

            @Override
            public boolean onScroll(MotionEvent a, MotionEvent b, float dx, float dy) {
                git(x + dx, y + dy);
                return true;
            }

            @Override
            public boolean onFling(MotionEvent a, MotionEvent b, float hx, float hy) {
                kaydirici.fling((int) x, (int) y, (int) -hx, (int) -hy, 0, (int) enX(), 0, (int) enY());
                postInvalidateOnAnimation();
                return true;
            }

            @Override
            public boolean onDoubleTap(MotionEvent e) {
                yakinlas(olcek > 1.2f ? 1 : 2.5f, e.getX(), e.getY());
                return true;
            }
        });
        yakinlik = new ScaleGestureDetector(c, new ScaleGestureDetector.SimpleOnScaleGestureListener() {
            @Override
            public boolean onScale(ScaleGestureDetector d) {
                yakinlas(olcek * d.getScaleFactor(), d.getFocusX(), d.getFocusY());
                return true;
            }
        });
    }

    /** Dosyayı arka planda açar. hazir: (sayfa sayısı) ya da hata olursa null. */
    void ac(File dosya, java.util.function.Consumer<Integer> hazir, BiConsumer<Integer, Integer> sayfaDegisti) {
        this.sayfaDegisti = sayfaDegisti;
        isci.execute(() -> {
            try {
                PdfRenderer p = new PdfRenderer(ParcelFileDescriptor.open(dosya, ParcelFileDescriptor.MODE_READ_ONLY));
                float[] o = new float[p.getPageCount()];
                for (int i = 0; i < o.length; i++) {
                    try (PdfRenderer.Page s = p.openPage(i)) {
                        o[i] = s.getHeight() / (float) s.getWidth();
                    }
                }
                post(() -> {
                    pdf = p;
                    oran = o;
                    yerlestir();
                    hazir.accept(o.length);
                });
            } catch (IOException | RuntimeException e) {
                post(() -> hazir.accept(null));
            }
        });
    }

    void kapat() {
        isci.execute(() -> {
            if (pdf != null) {
                pdf.close();
                pdf = null;
            }
        });
        isci.shutdown();
    }

    private float genislik() {
        return Math.max(1, getWidth() - 2 * bosluk);
    }

    private void yerlestir() {
        if (oran == null || getWidth() == 0) {
            return;
        }
        ust = new float[oran.length];
        float t = bosluk;
        for (int i = 0; i < oran.length; i++) {
            ust[i] = t;
            t += genislik() * oran[i] + bosluk;
        }
        boy = t;
        git(x, y);
    }

    @Override
    protected void onSizeChanged(int w, int h, int eskiW, int eskiH) {
        float yer = boy > 0 ? y / boy : 0;
        olcek = 1;
        sayfalar.evictAll();
        yerlestir();
        git(0, yer * boy);
    }

    private float enX() {
        return Math.max(0, getWidth() * olcek - getWidth());
    }

    private float enY() {
        return Math.max(0, boy * olcek - getHeight());
    }

    private void git(float yeniX, float yeniY) {
        x = Math.max(0, Math.min(enX(), yeniX));
        y = Math.max(0, Math.min(enY(), yeniY));
        removeCallbacks(netlestir);
        postDelayed(netlestir, 140);
        invalidate();
    }

    private void yakinlas(float yeni, float fx, float fy) {
        yeni = Math.max(1, Math.min(EN_BUYUK, yeni));
        float k = yeni / olcek;
        olcek = yeni;
        git((x + fx) * k - fx, (y + fy) * k - fy);
    }

    @Override
    public void computeScroll() {
        if (kaydirici.computeScrollOffset()) {
            git(kaydirici.getCurrX(), kaydirici.getCurrY());
            postInvalidateOnAnimation();
        }
    }

    @Override
    public boolean onTouchEvent(MotionEvent e) {
        yakinlik.onTouchEvent(e);
        if (!yakinlik.isInProgress()) {
            hareket.onTouchEvent(e);
        }
        return true;
    }

    private RectF yeri(int i) {
        float sol = bosluk * olcek - x, t = ust[i] * olcek - y;
        return new RectF(sol, t, sol + genislik() * olcek, t + genislik() * oran[i] * olcek);
    }

    private boolean gorunur(int i) {
        RectF r = yeri(i);
        return r.bottom > 0 && r.top < getHeight();
    }

    @Override
    protected void onDraw(Canvas c) {
        if (ust == null) {
            return;
        }
        boolean netVar = net != null && netOlcek == olcek && netX == x && netY == y;
        int orta = -1;
        for (int i = 0; i < oran.length; i++) {
            RectF r = yeri(i);
            if (r.bottom <= 0 || r.top >= getHeight()) {
                continue;
            }
            if (orta < 0 || r.top < getHeight() / 2f) {
                orta = i;
            }
            boya.setColor(Color.WHITE);
            c.drawRect(r, boya);
            Bitmap b = sayfalar.get(i);
            if (b != null) {
                c.drawBitmap(b, null, r, boya);
            } else {
                iste(i);
            }
        }
        if (netVar) {
            c.drawBitmap(net, 0, 0, boya);
        }
        if (orta >= 0 && orta != sonSayfa) {
            sonSayfa = orta;
            setContentDescription("Sayfa " + (orta + 1) + " / " + oran.length);
            sayfaDegisti.accept(orta + 1, oran.length);
        }
    }

    private void iste(int i) {
        if (!istenen.add(i)) {
            return;
        }
        int g = Math.min(1440, (int) genislik()), h = Math.max(1, Math.round(g * oran[i]));
        isci.execute(() -> {
            Bitmap b = null;
            if (pdf != null) {
                b = Bitmap.createBitmap(g, h, Bitmap.Config.ARGB_8888);
                b.eraseColor(Color.WHITE);
                try (PdfRenderer.Page s = pdf.openPage(i)) {
                    s.render(b, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                } catch (RuntimeException e) {
                    b = null;
                }
            }
            Bitmap sonuc = b;
            post(() -> {
                istenen.remove(i);
                if (sonuc != null) {
                    sayfalar.put(i, sonuc);
                    invalidate();
                }
            });
        });
    }

    /** Yakınlaştırma durunca ekrandaki alanı tam çözünürlükte yeniden çizer. */
    private void netCiz() {
        if (ust == null || olcek < 1.05f || !kaydirici.isFinished() || yakinlik.isInProgress()) {
            net = null;
            return;
        }
        float o = olcek, sx = x, sy = y;
        int w = getWidth(), h = getHeight();
        isci.execute(() -> {
            if (pdf == null || o != olcek || sx != x || sy != y) {
                return;
            }
            Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(b);
            Paint beyaz = new Paint();
            beyaz.setColor(Color.WHITE);
            for (int i = 0; i < oran.length; i++) {
                if (!gorunur(i)) {
                    continue;
                }
                RectF r = yeri(i);
                Rect kesit = new Rect(Math.max(0, (int) r.left), Math.max(0, (int) r.top), Math.min(w, (int) r.right), Math.min(h, (int) r.bottom));
                if (kesit.isEmpty()) {
                    continue;
                }
                c.drawRect(kesit, beyaz);
                try (PdfRenderer.Page s = pdf.openPage(i)) {
                    Matrix m = new Matrix();
                    m.setScale(r.width() / s.getWidth(), r.height() / s.getHeight());
                    m.postTranslate(r.left, r.top);
                    s.render(b, kesit, m, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                } catch (RuntimeException e) {
                    return;
                }
            }
            post(() -> {
                net = b;
                netOlcek = o;
                netX = sx;
                netY = sy;
                invalidate();
            });
        });
    }
}
