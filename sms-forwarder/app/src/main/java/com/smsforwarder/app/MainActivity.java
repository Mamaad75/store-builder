package com.smsforwarder.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.widget.LinearLayout;
import android.widget.Switch;

import java.util.ArrayList;
import java.util.List;

/** Home: master switch, permission state and the list of rules. */
public class MainActivity extends Activity {
    private Store store;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        store = new Store(this);
    }

    @Override
    protected void onResume() {
        super.onResume();
        render();
    }

    private boolean granted(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private void render() {
        LinearLayout page = Ui.page(this);
        page.addView(Ui.bold(this, getString(R.string.app_name), 26));

        boolean ready = granted(Manifest.permission.RECEIVE_SMS) && granted(Manifest.permission.SEND_SMS);
        if (!ready) {
            LinearLayout card = Ui.card(this, page);
            card.addView(Ui.bold(this, "برنامه هنوز اجازهٔ کار با پیامک ندارد", 17));
            card.addView(Ui.text(this, "برای دیدن پیامک‌های ورودی و فرستادن آن‌ها، دسترسی پیامک لازم است.",
                    15, R.color.muted), Ui.top(this, 4));
            card.addView(Ui.button(this, "دادن دسترسی", true, v -> askPermissions()), Ui.top(this, 12));
        }

        LinearLayout main = Ui.card(this, page);
        Switch master = new Switch(this);
        master.setText(store.isOn() ? "ارسال خودکار روشن است" : "ارسال خودکار خاموش است");
        master.setTextSize(17);
        master.setTextColor(getColor(R.color.ink));
        master.setMinHeight(Ui.dp(this, 48));
        master.setChecked(store.isOn());
        master.setOnCheckedChangeListener((v, on) -> {
            store.setOn(on);
            master.setText(on ? "ارسال خودکار روشن است" : "ارسال خودکار خاموش است");
        });
        main.addView(master, new LinearLayout.LayoutParams(-1, -2));

        page.addView(Ui.bold(this, "قانون‌ها", 19), Ui.top(this, 24));
        List<Rule> rules = store.rules();
        if (rules.isEmpty()) {
            page.addView(Ui.text(this, "هنوز قانونی نساخته‌اید. در هر قانون مشخص می‌کنید کدام پیامک‌ها "
                    + "برای چه کسی فرستاده شوند.", 15, R.color.muted), Ui.top(this, 6));
        }
        for (Rule rule : rules) addRule(page, rule);
        page.addView(Ui.button(this, "افزودن قانون", true,
                v -> startActivity(new Intent(this, RuleActivity.class))), Ui.top(this, 16));

        page.addView(Ui.button(this, "تاریخچهٔ ارسال", false,
                v -> startActivity(new Intent(this, LogActivity.class))), Ui.top(this, 28));
        page.addView(Ui.button(this, "پیامک‌ها فرستاده نمی‌شوند؟", false, v -> showHelp()), Ui.top(this, 8));
    }

    private void addRule(LinearLayout page, Rule rule) {
        LinearLayout card = Ui.card(this, page);
        LinearLayout row = Ui.row(this);
        row.addView(Ui.bold(this, rule.name, 17), Ui.grow());
        Switch enabled = new Switch(this);
        enabled.setMinHeight(Ui.dp(this, 48));
        enabled.setMinWidth(Ui.dp(this, 48));
        enabled.setContentDescription("فعال بودن " + rule.name);
        enabled.setChecked(rule.enabled);
        enabled.setOnCheckedChangeListener((v, on) -> {
            rule.enabled = on;
            store.saveRule(rule);
        });
        row.addView(enabled);
        card.addView(row);
        card.addView(Ui.text(this, summary(rule), 15, R.color.muted));
        card.setOnClickListener(v -> startActivity(
                new Intent(this, RuleActivity.class).putExtra("id", rule.id)));
    }

    static String summary(Rule r) {
        String from = "از " + join(r.senders, " یا ");
        String text = "متن شامل " + join(r.keywords, r.allKeywords ? " و " : " یا ");
        String when;
        if (r.senders.isEmpty() && r.keywords.isEmpty()) when = "همهٔ پیامک‌ها";
        else if (r.keywords.isEmpty()) when = from;
        else if (r.senders.isEmpty()) when = text;
        else when = from + (r.requireBoth ? "، و " : "، یا ") + text;
        return when + "\nارسال به " + join(r.destinations, "، ");
    }

    private static String join(List<Rule.Entry> list, String separator) {
        StringBuilder b = new StringBuilder();
        for (Rule.Entry e : list) {
            if (b.length() > 0) b.append(separator);
            b.append('\u2068').append(e.display()).append('\u2069');
        }
        return b.toString();
    }

    private void askPermissions() {
        List<String> p = new ArrayList<>();
        p.add(Manifest.permission.RECEIVE_SMS);
        p.add(Manifest.permission.SEND_SMS);
        if (Build.VERSION.SDK_INT >= 33) p.add(Manifest.permission.POST_NOTIFICATIONS);
        requestPermissions(p.toArray(new String[0]), 1);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        // An empty result means the request was interrupted, not refused.
        if (results.length == 0) return;
        render();
        if (granted(Manifest.permission.RECEIVE_SMS) && granted(Manifest.permission.SEND_SMS)) return;
        new AlertDialog.Builder(this)
                .setTitle("دسترسی پیامک داده نشد")
                .setMessage("اندروید برای برنامه‌هایی که از بیرون فروشگاه نصب شده‌اند این دسترسی را می‌بندد. "
                        + "در صفحهٔ بعد:\n\n"
                        + "۱. منوی سه‌نقطهٔ بالای صفحه را بزنید و Allow restricted settings را انتخاب کنید "
                        + "(اگر چنین گزینه‌ای نبود، از این مرحله بگذرید).\n"
                        + "۲. وارد Permissions و بعد SMS شوید و Allow را بزنید.")
                .setPositiveButton("باز کردن تنظیمات", (d, w) -> openAppSettings())
                .setNegativeButton("بعداً", null)
                .show();
    }

    private void openAppSettings() {
        startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.fromParts("package", getPackageName(), null)));
    }

    private void showHelp() {
        new AlertDialog.Builder(this)
                .setTitle("اگر پیامک‌ها فرستاده نمی‌شوند")
                .setMessage("• در شیائومی، هواوی، اوپو و ویوو گزینهٔ Autostart را برای این برنامه روشن کنید.\n\n"
                        + "• در تنظیمات برنامه، بخش Battery را روی Unrestricted بگذارید.\n\n"
                        + "• برنامه را Force stop نکنید؛ تا باز کردن دوباره‌اش پیامکی دریافت نمی‌کند.\n\n"
                        + "• سیم‌کارتی که پیامک را گرفته باید اعتبار داشته باشد؛ ارسال از همان سیم‌کارت انجام می‌شود.\n\n"
                        + "• پیام‌های RCS (چت در Google Messages) پیامک نیستند و فرستاده نمی‌شوند.\n\n"
                        + "• اندروید ۱۷ و بالاتر ممکن است پیامک‌های رمز یک‌بارمصرف را تا سه ساعت "
                        + "دیرتر به برنامه بدهد.")
                .setPositiveButton("تنظیمات برنامه", (d, w) -> openAppSettings())
                .setNegativeButton("بستن", null)
                .show();
    }
}
