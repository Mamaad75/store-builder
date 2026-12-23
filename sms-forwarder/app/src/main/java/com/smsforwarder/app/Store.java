package com.smsforwarder.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** Rules, the master switch and the forwarding history, all kept on the device only. */
final class Store {
    static final int SENDING = 0, SENT = 1, FAILED = 2;
    private static final int MAX_LOG = 200;

    static final class LogItem {
        long id, time;
        String rule, sender, number, label, text, error = "";
        int subId, status, partsLeft;

        private JSONObject toJson() throws JSONException {
            return new JSONObject().put("id", id).put("time", time).put("rule", rule)
                    .put("sender", sender).put("number", number).put("label", label)
                    .put("text", text).put("error", error).put("subId", subId)
                    .put("status", status).put("partsLeft", partsLeft);
        }

        private static LogItem fromJson(JSONObject o) throws JSONException {
            LogItem l = new LogItem();
            l.id = o.getLong("id");
            l.time = o.getLong("time");
            l.rule = o.getString("rule");
            l.sender = o.getString("sender");
            l.number = o.getString("number");
            l.label = o.getString("label");
            l.text = o.getString("text");
            l.error = o.getString("error");
            l.subId = o.getInt("subId");
            l.status = o.getInt("status");
            l.partsLeft = o.getInt("partsLeft");
            return l;
        }
    }

    private final SharedPreferences prefs;

    Store(Context c) {
        prefs = c.getApplicationContext().getSharedPreferences("store", Context.MODE_PRIVATE);
    }

    boolean isOn() {
        return prefs.getBoolean("on", true);
    }

    void setOn(boolean on) {
        prefs.edit().putBoolean("on", on).commit();
    }

    /** Monotonic id shared by rules and history. */
    private long nextId() {
        long id = prefs.getLong("nextId", 1);
        prefs.edit().putLong("nextId", id + 1).commit();
        return id;
    }

    List<Rule> rules() {
        List<Rule> out = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(prefs.getString("rules", "[]"));
            for (int i = 0; i < a.length(); i++) out.add(Rule.fromJson(a.getJSONObject(i)));
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
        return out;
    }

    Rule rule(long id) {
        for (Rule r : rules()) if (r.id == id) return r;
        return null;
    }

    void saveRule(Rule rule) {
        List<Rule> all = rules();
        if (rule.id == 0) rule.id = nextId();
        boolean replaced = false;
        for (int i = 0; i < all.size(); i++) {
            if (all.get(i).id == rule.id) {
                all.set(i, rule);
                replaced = true;
            }
        }
        if (!replaced) all.add(rule);
        writeRules(all);
    }

    void deleteRule(long id) {
        List<Rule> kept = new ArrayList<>();
        for (Rule r : rules()) if (r.id != id) kept.add(r);
        writeRules(kept);
    }

    private void writeRules(List<Rule> all) {
        try {
            JSONArray a = new JSONArray();
            for (Rule r : all) a.put(r.toJson());
            prefs.edit().putString("rules", a.toString()).commit();
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Newest first. */
    List<LogItem> log() {
        List<LogItem> out = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(prefs.getString("log", "[]"));
            for (int i = 0; i < a.length(); i++) out.add(LogItem.fromJson(a.getJSONObject(i)));
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
        return out;
    }

    LogItem logItem(long id) {
        for (LogItem l : log()) if (l.id == id) return l;
        return null;
    }

    void saveLog(LogItem item) {
        List<LogItem> all = log();
        if (item.id == 0) {
            item.id = nextId();
            all.add(0, item);
        } else {
            for (int i = 0; i < all.size(); i++) if (all.get(i).id == item.id) all.set(i, item);
        }
        try {
            JSONArray a = new JSONArray();
            for (int i = 0; i < Math.min(all.size(), MAX_LOG); i++) a.put(all.get(i).toJson());
            prefs.edit().putString("log", a.toString()).commit();
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    void clearLog() {
        prefs.edit().remove("log").commit();
    }
}
