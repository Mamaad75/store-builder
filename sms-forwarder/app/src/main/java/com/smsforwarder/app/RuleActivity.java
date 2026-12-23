package com.smsforwarder.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.database.Cursor;
import android.os.Bundle;
import android.provider.ContactsContract.CommonDataKinds.Phone;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.Toast;

import org.json.JSONException;
import org.json.JSONObject;

/** Create or edit one rule. */
public class RuleActivity extends Activity {
    private static final int PICK_SENDER = 1, PICK_DESTINATION = 2;

    private Store store;
    private Rule rule;
    EditText name;
    EntryList senders, keywords, destinations;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        store = new Store(this);
        try {
            if (state != null) rule = Rule.fromJson(new JSONObject(state.getString("rule")));
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
        if (rule == null) rule = store.rule(getIntent().getLongExtra("id", 0));
        if (rule == null) rule = new Rule();

        LinearLayout page = Ui.page(this);
        page.addView(Ui.bold(this, rule.id == 0 ? "قانون تازه" : "ویرایش قانون", 24));

        LinearLayout c = section(page, "نام قانون", "اختیاری؛ برای این‌که در فهرست پیدایش کنید.");
        name = new EditText(this);
        name.setId(1001);
        name.setSingleLine();
        name.setHint("مثلاً پیامک‌های بانک");
        name.setText(rule.name);
        name.setTextSize(16);
        name.setTextColor(getColor(R.color.ink));
        name.setHintTextColor(getColor(R.color.muted));
        c.addView(name, new LinearLayout.LayoutParams(-1, -2));

        c = section(page, "فرستنده", "شماره یا نام فرستنده، مثل ۰۹۱۲۱۲۳۴۵۶۷ یا Bank Mellat. "
                + "خالی یعنی هر فرستنده‌ای.");
        senders = new EntryList(this, rule.senders, "شماره یا نام", false, () -> pick(PICK_SENDER));
        senders.input.setId(1002);
        c.addView(senders);

        c = section(page, "متن پیامک", "کلمه یا عبارتی که باید در متن باشد. خالی یعنی هر متنی.");
        keywords = new EntryList(this, rule.keywords, "کلمه یا عبارت", false, null);
        keywords.input.setId(1003);
        c.addView(keywords);
        CheckBox all = check("همهٔ عبارت‌ها با هم در متن باشند", rule.allKeywords);
        all.setOnCheckedChangeListener((v, on) -> rule.allKeywords = on);
        c.addView(all);

        c = section(page, "اگر هم فرستنده و هم متن را پر کرده‌اید", null);
        RadioGroup group = new RadioGroup(this);
        RadioButton both = new RadioButton(this), either = new RadioButton(this);
        both.setId(1005);
        either.setId(1006);
        both.setText("هر دو باید درست باشند");
        either.setText("یکی کافی است");
        for (RadioButton b : new RadioButton[]{both, either}) {
            b.setTextSize(16);
            b.setTextColor(getColor(R.color.ink));
            b.setMinHeight(Ui.dp(this, 48));
            group.addView(b, new RadioGroup.LayoutParams(-1, -2));
        }
        group.check(rule.requireBoth ? both.getId() : either.getId());
        group.setOnCheckedChangeListener((g, id) -> rule.requireBoth = id == both.getId());
        c.addView(group);

        c = section(page, "ارسال به", "یک یا چند شماره.");
        destinations = new EntryList(this, rule.destinations, "شماره موبایل", true, () -> pick(PICK_DESTINATION));
        destinations.input.setId(1004);
        c.addView(destinations);
        CheckBox include = check("شمارهٔ فرستندهٔ اصلی اول پیامک نوشته شود", rule.includeSender);
        include.setOnCheckedChangeListener((v, on) -> rule.includeSender = on);
        c.addView(include);

        page.addView(Ui.button(this, "ذخیره", true, v -> save()), Ui.top(this, 20));
        if (rule.id != 0) {
            android.widget.Button delete = Ui.button(this, "حذف قانون", false, v -> confirmDelete());
            delete.setTextColor(getColor(R.color.danger));
            page.addView(delete, Ui.top(this, 8));
        }
    }

    private LinearLayout section(LinearLayout page, String title, String note) {
        LinearLayout card = Ui.card(this, page);
        card.addView(Ui.bold(this, title, 17));
        if (note != null) card.addView(Ui.text(this, note, 14, R.color.muted), Ui.top(this, 2));
        return card;
    }

    private CheckBox check(String label, boolean on) {
        CheckBox b = new CheckBox(this);
        b.setText(label);
        b.setTextSize(16);
        b.setTextColor(getColor(R.color.ink));
        b.setMinHeight(Ui.dp(this, 48));
        b.setChecked(on);
        return b;
    }

    /** The system picker grants access to the chosen number only, so no contacts permission is needed. */
    private void pick(int request) {
        try {
            startActivityForResult(new Intent(Intent.ACTION_PICK, Phone.CONTENT_URI), request);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "برنامهٔ مخاطبین پیدا نشد؛ شماره را دستی بنویسید", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (result != RESULT_OK || data == null || data.getData() == null) return;
        try (Cursor c = getContentResolver().query(data.getData(),
                new String[]{Phone.NUMBER, Phone.DISPLAY_NAME}, null, null, null)) {
            if (c == null || !c.moveToFirst()) return;
            String number = c.getString(0), label = c.getString(1);
            if (number == null || TextMatch.cleanNumber(number) == null) {
                Toast.makeText(this, "این مخاطب شمارهٔ درستی ندارد", Toast.LENGTH_LONG).show();
                return;
            }
            (request == PICK_SENDER ? senders : destinations).add(number, label == null ? "" : label);
        }
    }

    void save() {
        // Text typed but not yet added still counts.
        if (!senders.commitInput() | !keywords.commitInput() | !destinations.commitInput()) return;
        if (rule.destinations.isEmpty()) {
            destinations.input.setError("دست‌کم یک شماره وارد کنید");
            destinations.input.requestFocus();
            return;
        }
        rule.name = name.getText().toString().trim();
        if (rule.name.isEmpty()) rule.name = "ارسال به " + rule.destinations.get(0).display();
        if (!rule.senders.isEmpty() || !rule.keywords.isEmpty()) {
            store();
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle("همهٔ پیامک‌ها فرستاده شوند؟")
                .setMessage("فرستنده و متن خالی است، پس هر پیامکی که برسد، از جمله رمزهای بانکی، فرستاده می‌شود.")
                .setPositiveButton("بله، همه را بفرست", (d, w) -> store())
                .setNegativeButton("برگشت", null)
                .show();
    }

    private void store() {
        store.saveRule(rule);
        finish();
    }

    private void confirmDelete() {
        new AlertDialog.Builder(this)
                .setTitle("این قانون حذف شود؟")
                .setPositiveButton("حذف", (d, w) -> {
                    store.deleteRule(rule.id);
                    finish();
                })
                .setNegativeButton("انصراف", null)
                .show();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        try {
            out.putString("rule", rule.toJson().toString());
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }
}
