package com.smsforwarder.app;

import java.util.Locale;

/** Text and phone number comparison that tolerates Persian/Arabic spelling and number formats. */
final class TextMatch {
    private TextMatch() {}

    static String digitsToAscii(String s) {
        StringBuilder b = new StringBuilder(s.length());
        for (char c : s.toCharArray()) {
            if (c >= '۰' && c <= '۹') c = (char) (c - '۰' + '0');
            else if (c >= '٠' && c <= '٩') c = (char) (c - '٠' + '0');
            b.append(c);
        }
        return b.toString();
    }

    static String normalize(String s) {
        return digitsToAscii(s)
                .replace('ي', 'ی').replace('ى', 'ی').replace('ك', 'ک')
                // Diacritics, tatweel and invisible direction marks.
                .replaceAll("[\\u064B-\\u0652\\u0640\\u200B\\u200D-\\u200F\\u202A-\\u202E\\u2066-\\u2069\\uFEFF]", "")
                // Zero-width non-joiner and any run of whitespace count as one space.
                .replaceAll("[\\u200C\\u00A0\\s]+", " ")
                .trim()
                .toLowerCase(Locale.ROOT);
    }

    static boolean contains(String body, String keyword) {
        String k = normalize(keyword);
        return !k.isEmpty() && normalize(body).contains(k);
    }

    /** Dialable form (digits with an optional leading +), or null if this is not a phone number. */
    static String cleanNumber(String s) {
        String n = normalize(s).replaceAll("[\\s\\-().]", "");
        return n.matches("\\+?[0-9]{3,20}") ? n : null;
    }

    /** National form, so +98912…, 0098912…, 0912… and 912… are all equal. */
    private static String national(String n) {
        if (n.startsWith("+")) n = n.substring(1);
        else if (n.startsWith("00")) n = n.substring(2);
        else if (!(n.length() == 12 && n.startsWith("98"))) return n.startsWith("0") ? n.substring(1) : n;
        return n.startsWith("98") ? n.substring(2) : n;
    }

    static boolean sameNumber(String a, String b) {
        String x = cleanNumber(a), y = cleanNumber(b);
        if (x == null || y == null) return false;
        x = national(x);
        y = national(y);
        if (x.equals(y)) return true;
        // Other countries: the last ten digits identify the subscriber.
        return x.length() >= 10 && y.length() >= 10
                && x.substring(x.length() - 10).equals(y.substring(y.length() - 10));
    }

    /** Numbers are compared as numbers; named senders ("Bank Mellat") by containment. */
    static boolean senderMatches(String wanted, String sender) {
        return cleanNumber(wanted) != null ? sameNumber(wanted, sender) : contains(sender, wanted);
    }
}
