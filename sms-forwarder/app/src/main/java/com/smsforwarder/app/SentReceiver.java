package com.smsforwarder.app;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.telephony.SmsManager;

/** Gets one result per message part from the radio and updates the history. */
public class SentReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        onResult(context, intent.getLongExtra("id", 0), getResultCode());
    }

    static void onResult(Context context, long id, int code) {
        Store store = new Store(context);
        Store.LogItem item = store.logItem(id);
        if (item == null || item.status != Store.SENDING) return;
        if (code != Activity.RESULT_OK) {
            Forwarder.fail(context, store, item, describe(code));
            return;
        }
        item.partsLeft--;
        if (item.partsLeft <= 0) item.status = Store.SENT;
        store.saveLog(item);
    }

    private static String describe(int code) {
        switch (code) {
            case SmsManager.RESULT_ERROR_NO_SERVICE: return "آنتن در دسترس نیست";
            case SmsManager.RESULT_ERROR_RADIO_OFF: return "گوشی در حالت هواپیما است";
            case SmsManager.RESULT_ERROR_LIMIT_EXCEEDED: return "تعداد پیامک از سقف مجاز اندروید گذشت";
            default: return "خطای ارسال (کد " + code + ")، اعتبار سیم‌کارت را بررسی کنید";
        }
    }
}
