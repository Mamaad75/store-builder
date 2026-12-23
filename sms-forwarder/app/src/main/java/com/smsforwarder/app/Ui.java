package com.smsforwarder.app;

import android.app.Activity;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** Small view helpers shared by the screens. The interface is Persian, so it is always right-to-left. */
final class Ui {
    private Ui() {}

    static int dp(Context c, float v) {
        return Math.round(v * c.getResources().getDisplayMetrics().density);
    }

    /** A scrolling column set as the activity's content. */
    static LinearLayout page(Activity a) {
        LinearLayout col = column(a);
        int p = dp(a, 16);
        col.setPadding(p, p, p, dp(a, 32));
        ScrollView scroll = new ScrollView(a);
        scroll.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        scroll.setFillViewport(true);
        scroll.addView(col);
        a.setContentView(scroll);
        return col;
    }

    static LinearLayout column(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        return l;
    }

    static LinearLayout row(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setGravity(Gravity.CENTER_VERTICAL);
        return l;
    }

    static LinearLayout card(Context c, LinearLayout parent) {
        LinearLayout l = column(c);
        int p = dp(c, 16);
        l.setPadding(p, dp(c, 14), p, dp(c, 14));
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(c.getColor(R.color.card));
        shape.setCornerRadius(dp(c, 14));
        l.setBackground(new RippleDrawable(ColorStateList.valueOf(c.getColor(R.color.line)), shape, null));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(c, 12);
        parent.addView(l, lp);
        return l;
    }

    static TextView text(Context c, String s, float sp, int color) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(c.getColor(color));
        t.setTextDirection(View.TEXT_DIRECTION_ANY_RTL);
        t.setLineSpacing(0, 1.15f);
        return t;
    }

    static TextView bold(Context c, String s, float sp) {
        TextView t = text(c, s, sp, R.color.ink);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    static Button button(Context c, String s, boolean primary, View.OnClickListener onClick) {
        Button b = new Button(c);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextSize(15);
        b.setMinHeight(dp(c, 48));
        b.setStateListAnimator(null);
        b.setTextColor(c.getColor(primary ? R.color.on_accent : R.color.accent));
        GradientDrawable shape = new GradientDrawable();
        shape.setCornerRadius(dp(c, 12));
        if (primary) shape.setColor(c.getColor(R.color.accent));
        else shape.setStroke(dp(c, 1), c.getColor(R.color.line));
        GradientDrawable mask = new GradientDrawable();
        mask.setCornerRadius(dp(c, 12));
        mask.setColor(0xFFFFFFFF);
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33888888), shape, mask));
        b.setOnClickListener(onClick);
        return b;
    }

    static LinearLayout.LayoutParams top(Context c, int dp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(c, dp);
        return lp;
    }

    static LinearLayout.LayoutParams grow() {
        return new LinearLayout.LayoutParams(0, -2, 1);
    }
}
