package com.smsforwarder.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.text.format.DateUtils;
import android.widget.LinearLayout;

import java.util.List;

/** History of forwarded messages, with a retry for the failed ones. */
public class LogActivity extends Activity {
    @Override
    protected void onResume() {
        super.onResume();
        render();
    }

    private void render() {
        Store store = new Store(this);
        LinearLayout page = Ui.page(this);
        page.addView(Ui.bold(this, "تاریخچهٔ ارسال", 24));
        List<Store.LogItem> log = store.log();
        if (log.isEmpty()) {
            page.addView(Ui.text(this, "هنوز پیامکی فرستاده نشده است.", 15, R.color.muted), Ui.top(this, 8));
            return;
        }
        for (Store.LogItem item : log) {
            LinearLayout card = Ui.card(this, page);
            String to = item.label.isEmpty() ? item.number : item.label;
            card.addView(Ui.bold(this, "از \u2068" + item.sender + "\u2069 به \u2068" + to + "\u2069", 16));
            String when = DateUtils.formatDateTime(this, item.time, DateUtils.FORMAT_SHOW_DATE
                    | DateUtils.FORMAT_SHOW_TIME | DateUtils.FORMAT_ABBREV_ALL);
            String status = item.status == Store.SENT ? "ارسال شد"
                    : item.status == Store.FAILED ? "ارسال نشد: " + item.error : "در حال ارسال";
            card.addView(Ui.text(this, status, 14,
                    item.status == Store.FAILED ? R.color.danger : R.color.accent), Ui.top(this, 2));
            card.addView(Ui.text(this, "\u2068" + when + "\u2069، قانون «" + item.rule + "»",
                    13, R.color.muted), Ui.top(this, 2));
            card.addView(Ui.text(this, item.text, 15, R.color.ink), Ui.top(this, 8));
            if (item.status == Store.FAILED) {
                card.addView(Ui.button(this, "ارسال دوباره", false, v -> {
                    Forwarder.send(this, store, item);
                    render();
                }), Ui.top(this, 10));
            }
        }
        page.addView(Ui.button(this, "پاک کردن تاریخچه", false, v -> new AlertDialog.Builder(this)
                .setTitle("تاریخچه پاک شود؟")
                .setPositiveButton("پاک کردن", (d, w) -> {
                    store.clearLog();
                    render();
                })
                .setNegativeButton("انصراف", null)
                .show()), Ui.top(this, 20));
    }
}
