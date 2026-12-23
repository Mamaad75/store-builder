package com.smsforwarder.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.telephony.SmsManager;

import java.util.ArrayList;
import java.util.List;

/** Applies the rules to an incoming message and sends the copies. */
final class Forwarder {
    private Forwarder() {}

    static void onIncoming(Context c, String sender, String body, int subId) {
        Store store = new Store(c);
        if (!store.isOn()) return;
        List<String> done = new ArrayList<>();
        for (Rule rule : store.rules()) {
            if (!rule.matches(sender, body)) continue;
            for (Rule.Entry dest : rule.destinations) {
                // Never send a message back to whoever wrote it: two forwarding phones would loop.
                if (TextMatch.sameNumber(dest.value, sender) || containsNumber(done, dest.value)) continue;
                done.add(dest.value);
                Store.LogItem item = new Store.LogItem();
                item.time = System.currentTimeMillis();
                item.rule = rule.name;
                item.sender = sender;
                item.number = dest.value;
                item.label = dest.label;
                item.text = rule.includeSender ? "از: " + sender + "\n" + body : body;
                item.subId = subId;
                send(c, store, item);
            }
        }
    }

    private static boolean containsNumber(List<String> list, String number) {
        for (String n : list) if (TextMatch.sameNumber(n, number)) return true;
        return false;
    }

    /** Sends (or re-sends) a history item; the outcome arrives in {@link SentReceiver}. */
    static void send(Context c, Store store, Store.LogItem item) {
        item.status = Store.SENDING;
        item.error = "";
        try {
            // Reply from the SIM that received the message; fall back to the default SIM.
            SmsManager sms = item.subId >= 0
                    ? SmsManager.getSmsManagerForSubscriptionId(item.subId) : SmsManager.getDefault();
            ArrayList<String> parts = sms.divideMessage(item.text);
            item.partsLeft = parts.size();
            store.saveLog(item);
            ArrayList<PendingIntent> results = new ArrayList<>();
            for (int i = 0; i < parts.size(); i++) {
                Intent result = new Intent(c, SentReceiver.class)
                        .setData(Uri.parse("smsforwarder:" + item.id + "/" + i))
                        .putExtra("id", item.id);
                results.add(PendingIntent.getBroadcast(c, 0, result,
                        PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
            }
            sms.sendMultipartTextMessage(item.number, null, parts, results, null);
        } catch (RuntimeException e) {
            // Missing permission, no telephony, or a rejected number: record it instead of crashing.
            fail(c, store, item, e instanceof SecurityException
                    ? "مجوز ارسال پیامک داده نشده" : String.valueOf(e.getMessage()));
        }
    }

    static void fail(Context c, Store store, Store.LogItem item, String error) {
        item.status = Store.FAILED;
        item.error = error;
        store.saveLog(item);

        NotificationManager nm = c.getSystemService(NotificationManager.class);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(
                    "failures", "خطای ارسال", NotificationManager.IMPORTANCE_DEFAULT));
            b = new Notification.Builder(c, "failures");
        } else {
            b = new Notification.Builder(c);
        }
        String to = item.label.isEmpty() ? item.number : item.label;
        nm.notify((int) item.id, b.setSmallIcon(R.drawable.ic_stat)
                .setContentTitle("پیامک به " + to + " ارسال نشد")
                .setContentText(error)
                .setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(c, 0,
                        new Intent(c, LogActivity.class), PendingIntent.FLAG_IMMUTABLE))
                .build());
    }
}
