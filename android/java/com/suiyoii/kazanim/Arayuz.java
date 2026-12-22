package com.suiyoii.kazanim;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Insets;
import android.os.Build;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Yerli ekranların ortak görünümü: tema renkleri, sistem çubuğu boşlukları ve üst çubuk. */
final class Arayuz {
    private Arayuz() {}

    static SharedPreferences tercih(Context c) {
        return c.getSharedPreferences("AnaEkran", Context.MODE_PRIVATE);
    }

    static int zemin(Context c) {
        return tercih(c).getInt("zemin", Color.WHITE);
    }

    static int yazi(Context c) {
        return tercih(c).getBoolean("koyu", false) ? 0xFFF0F2F5 : 0xFF1A2130;
    }

    static int dp(Context c, float n) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, n, c.getResources().getDisplayMetrics()));
    }

    static void kenarBosluklari(View kok) {
        if (Build.VERSION.SDK_INT >= 30) {
            kok.setOnApplyWindowInsetsListener((v, w) -> {
                Insets i = w.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
    }

    /** Sistem çubuklarını seçili temaya uydurur. */
    @SuppressWarnings("deprecation")
    static void temaUygula(Activity a, View kok, int zemin, boolean koyu) {
        kok.setBackgroundColor(zemin);
        a.getWindow().setStatusBarColor(zemin);
        a.getWindow().setNavigationBarColor(zemin);
        if (Build.VERSION.SDK_INT >= 30) {
            int acik = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            a.getWindow().getInsetsController().setSystemBarsAppearance(koyu ? 0 : acik, acik);
        } else {
            kok.setSystemUiVisibility(koyu ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        }
    }

    static LinearLayout ekran(Activity a) {
        LinearLayout kok = new LinearLayout(a);
        kok.setOrientation(LinearLayout.VERTICAL);
        kenarBosluklari(kok);
        a.setContentView(kok);
        temaUygula(a, kok, zemin(a), tercih(a).getBoolean("koyu", false));
        return kok;
    }

    static ImageButton dugme(Context c, int simge, String ad, View.OnClickListener is) {
        ImageButton b = new ImageButton(c);
        TypedValue v = new TypedValue();
        c.getTheme().resolveAttribute(android.R.attr.selectableItemBackgroundBorderless, v, true);
        b.setBackgroundResource(v.resourceId);
        b.setImageResource(simge);
        b.setImageTintList(ColorStateList.valueOf(yazi(c)));
        b.setContentDescription(ad);
        b.setTooltipText(ad);
        b.setOnClickListener(is);
        b.setLayoutParams(new LinearLayout.LayoutParams(dp(c, 48), dp(c, 56)));
        return b;
    }

    /** Geri düğmesi, iki satırlık başlık ve sağda düğmeler. Dönen dizi: başlık, alt satır. */
    static TextView[] ustCubuk(Activity a, LinearLayout kok, int geriSimge, View... sag) {
        LinearLayout c = new LinearLayout(a);
        c.setGravity(Gravity.CENTER_VERTICAL);
        c.addView(dugme(a, geriSimge, "Geri", v -> a.finish()));
        LinearLayout orta = new LinearLayout(a);
        orta.setOrientation(LinearLayout.VERTICAL);
        TextView baslik = metin(a, 17), alt = metin(a, 13);
        baslik.setTypeface(null, android.graphics.Typeface.BOLD);
        alt.setAlpha(0.75f);
        orta.addView(baslik);
        orta.addView(alt);
        c.addView(orta, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
        for (View v : sag) {
            c.addView(v);
        }
        kok.addView(c, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(a, 56)));
        return new TextView[] {baslik, alt};
    }

    static TextView metin(Context c, int boy) {
        TextView t = new TextView(c);
        t.setTextSize(boy);
        t.setTextColor(yazi(c));
        t.setSingleLine(true);
        t.setEllipsize(TextUtils.TruncateAt.END);
        return t;
    }
}
