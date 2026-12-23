package com.smsforwarder.app;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** One forwarding rule: which messages it catches and where they go. */
final class Rule {

    /** A list item: what is matched or dialled, plus an optional contact name for display. */
    static final class Entry {
        final String value;
        final String label;

        Entry(String value, String label) {
            this.value = value;
            this.label = label == null ? "" : label;
        }

        String display() {
            return label.isEmpty() ? value : label;
        }
    }

    long id;
    String name = "";
    boolean enabled = true;
    final List<Entry> senders = new ArrayList<>();
    final List<Entry> keywords = new ArrayList<>();
    final List<Entry> destinations = new ArrayList<>();
    /** true: every keyword must appear; false: any one is enough. */
    boolean allKeywords;
    /** When both senders and keywords are set: true = both must match, false = either. */
    boolean requireBoth = true;
    boolean includeSender = true;

    boolean matches(String sender, String body) {
        if (!enabled) return false;
        boolean senderOk = false;
        for (Entry e : senders) senderOk |= TextMatch.senderMatches(e.value, sender);
        boolean textOk = allKeywords && !keywords.isEmpty();
        for (Entry e : keywords) {
            boolean hit = TextMatch.contains(body, e.value);
            textOk = allKeywords ? textOk && hit : textOk || hit;
        }
        if (senders.isEmpty() && keywords.isEmpty()) return true;
        if (senders.isEmpty()) return textOk;
        if (keywords.isEmpty()) return senderOk;
        return requireBoth ? senderOk && textOk : senderOk || textOk;
    }

    JSONObject toJson() throws JSONException {
        return new JSONObject()
                .put("id", id).put("name", name).put("enabled", enabled)
                .put("senders", write(senders)).put("keywords", write(keywords))
                .put("destinations", write(destinations))
                .put("allKeywords", allKeywords).put("requireBoth", requireBoth)
                .put("includeSender", includeSender);
    }

    static Rule fromJson(JSONObject o) throws JSONException {
        Rule r = new Rule();
        r.id = o.getLong("id");
        r.name = o.getString("name");
        r.enabled = o.getBoolean("enabled");
        read(o.getJSONArray("senders"), r.senders);
        read(o.getJSONArray("keywords"), r.keywords);
        read(o.getJSONArray("destinations"), r.destinations);
        r.allKeywords = o.getBoolean("allKeywords");
        r.requireBoth = o.getBoolean("requireBoth");
        r.includeSender = o.getBoolean("includeSender");
        return r;
    }

    private static JSONArray write(List<Entry> list) throws JSONException {
        JSONArray a = new JSONArray();
        for (Entry e : list) a.put(new JSONObject().put("value", e.value).put("label", e.label));
        return a;
    }

    private static void read(JSONArray a, List<Entry> into) throws JSONException {
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.getJSONObject(i);
            into.add(new Entry(o.getString("value"), o.getString("label")));
        }
    }
}
