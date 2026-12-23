package com.smsforwarder.app;

import android.content.Context;
import android.text.InputType;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;

/** Editable list of senders, keywords or destinations: an input box above the added items. */
final class EntryList extends LinearLayout {
    private final List<Rule.Entry> entries;
    private final boolean numbersOnly;
    final EditText input;
    private final LinearLayout items;

    EntryList(Context c, List<Rule.Entry> entries, String hint, boolean numbersOnly, Runnable pickContact) {
        super(c);
        this.entries = entries;
        this.numbersOnly = numbersOnly;
        setOrientation(VERTICAL);

        LinearLayout row = Ui.row(c);
        input = new EditText(c);
        input.setHint(hint);
        input.setTextSize(16);
        input.setTextColor(c.getColor(R.color.ink));
        input.setHintTextColor(c.getColor(R.color.muted));
        input.setInputType(numbersOnly ? InputType.TYPE_CLASS_PHONE : InputType.TYPE_CLASS_TEXT);
        input.setTextDirection(View.TEXT_DIRECTION_ANY_RTL);
        input.setGravity(android.view.Gravity.START | android.view.Gravity.CENTER_VERTICAL);
        input.setImeOptions(EditorInfo.IME_ACTION_DONE);
        input.setOnEditorActionListener((v, a, e) -> {
            commitInput();
            return true;
        });
        row.addView(input, Ui.grow());
        Button add = Ui.button(c, "افزودن", false, v -> commitInput());
        LayoutParams lp = new LayoutParams(-2, -2);
        lp.setMarginStart(Ui.dp(c, 8));
        row.addView(add, lp);
        addView(row);
        if (pickContact != null) {
            addView(Ui.button(c, "انتخاب از مخاطبین", false, v -> pickContact.run()), Ui.top(c, 8));
        }
        items = Ui.column(c);
        addView(items);
        render();
    }

    /** Adds whatever is typed. Returns false, with an error shown, if it is not acceptable. */
    boolean commitInput() {
        String s = input.getText().toString().trim();
        if (s.isEmpty()) return true;
        if (numbersOnly && TextMatch.cleanNumber(s) == null) {
            input.setError("شماره درست نیست");
            input.requestFocus();
            return false;
        }
        add(s, "");
        input.setText("");
        return true;
    }

    void add(String value, String label) {
        String number = TextMatch.cleanNumber(value);
        if (number != null && (numbersOnly || !label.isEmpty())) value = number;
        for (Rule.Entry e : entries) if (e.value.equals(value)) return;
        entries.add(new Rule.Entry(value, label));
        render();
    }

    private void render() {
        items.removeAllViews();
        for (Rule.Entry e : entries) {
            LinearLayout row = Ui.row(getContext());
            // Isolate the value so "+98…" is not reordered inside right-to-left text.
            boolean number = TextMatch.cleanNumber(e.value) != null;
            String value = (number ? "\u2066" : "\u2068") + e.value + "\u2069";
            TextView shown = Ui.text(getContext(),
                    e.label.isEmpty() ? value : e.label + "  " + value, 16, R.color.ink);
            shown.setTextDirection(View.TEXT_DIRECTION_RTL);
            row.addView(shown, Ui.grow());
            TextView remove = Ui.text(getContext(), "حذف", 14, R.color.danger);
            int p = Ui.dp(getContext(), 14);
            remove.setPadding(p, p, p, p);
            remove.setContentDescription("حذف " + e.display());
            remove.setOnClickListener(v -> {
                entries.remove(e);
                render();
            });
            row.addView(remove);
            items.addView(row);
        }
    }
}
