package com.smsforwarder.app;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.app.Application;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.telephony.SmsManager;

import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowSmsManager;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = {23, 34})
public class ForwardingTest {
    private static final int SIM = 1;
    private Application app;
    private Store store;
    private ShadowSmsManager sms;

    @Before public void setUp() {
        app = RuntimeEnvironment.getApplication();
        store = new Store(app);
        sms = shadowOf(SmsManager.getSmsManagerForSubscriptionId(SIM));
        // SmsManager instances are static and outlive a single test.
        sms.clearLastSentMultipartTextMessageParams();
    }

    private Rule rule(String sender, String keyword, String... to) {
        Rule r = new Rule();
        r.name = "r";
        if (sender != null) r.senders.add(new Rule.Entry(sender, ""));
        if (keyword != null) r.keywords.add(new Rule.Entry(keyword, ""));
        for (String t : to) r.destinations.add(new Rule.Entry(t, ""));
        return r;
    }

    private void incoming(String sender, String body) {
        Forwarder.onIncoming(app, sender, body, SIM);
    }

    private ShadowSmsManager.TextMultipartParams last() {
        return sms.getLastSentMultipartTextMessageParams();
    }

    @Test public void forwardsBySender() {
        store.saveRule(rule("09121234567", null, "09350000000"));
        incoming("+989120000000", "x");
        assertNull(last());
        incoming("+989121234567", "سلام");
        assertEquals("09350000000", last().getDestinationAddress());
        assertEquals("از: +989121234567\nسلام", String.join("", last().getParts()));
    }

    @Test @Config(sdk = 34) public void deviceWithoutSmsIsReportedNotCrashed() {
        store.saveRule(rule(null, null, "09350000000"));
        // Without a known SIM the framework looks for the SMS service, which is absent here.
        Forwarder.onIncoming(app, "s", "x", -1);
        assertEquals(Store.FAILED, store.log().get(0).status);
    }

    @Test public void bothOrEither() {
        Rule r = rule("mellat", "واریز", "09350000000");
        assertFalse(r.matches("Bank Mellat", "برداشت"));
        assertTrue(r.matches("Bank Mellat", "واریز ۱۰۰"));
        r.requireBoth = false;
        assertTrue(r.matches("Bank Mellat", "برداشت"));
        assertTrue(r.matches("other", "واریز"));
        assertFalse(r.matches("other", "برداشت"));
    }

    @Test public void anyOrAllKeywords() {
        Rule r = rule(null, "a", "09350000000");
        r.keywords.add(new Rule.Entry("b", ""));
        assertTrue(r.matches("s", "b"));
        r.allKeywords = true;
        assertFalse(r.matches("s", "b"));
        assertTrue(r.matches("s", "a b"));
    }

    @Test public void masterSwitchAndDisabledRule() {
        Rule r = rule(null, null, "09350000000");
        store.saveRule(r);
        store.setOn(false);
        incoming("s", "x");
        store.setOn(true);
        r.enabled = false;
        store.saveRule(r);
        incoming("s", "x");
        assertNull(last());
    }

    @Test public void neverLoopsAndNeverDuplicates() {
        store.saveRule(rule(null, null, "09350000000"));
        store.saveRule(rule(null, null, "+989350000000"));
        incoming("+989350000000", "x");
        assertEquals(0, store.log().size());
        incoming("s", "x");
        assertEquals(1, store.log().size());
        assertEquals(Store.SENDING, store.log().get(0).status);
    }

    @Test public void recordsOutcomeOfEveryPart() throws Exception {
        store.saveRule(rule(null, null, "09350000000"));
        incoming("s", "x");
        Store.LogItem item = store.log().get(0);
        assertEquals(item.error, Store.SENDING, item.status);
        item.partsLeft = 2;
        store.saveLog(item);
        Intent result = shadowOf((PendingIntent) last().getSentIntents().get(0)).getSavedIntent();
        assertEquals(SentReceiver.class.getName(), result.getComponent().getClassName());
        assertEquals(item.id, result.getLongExtra("id", 0));
        SentReceiver.onResult(app, item.id, Activity.RESULT_OK);
        assertEquals(Store.SENDING, store.log().get(0).status);
        SentReceiver.onResult(app, item.id, Activity.RESULT_OK);
        assertEquals(Store.SENT, store.log().get(0).status);
    }

    @Test public void failureIsRecordedAndNotified() throws Exception {
        store.saveRule(rule(null, null, "09350000000"));
        incoming("s", "x");
        SentReceiver.onResult(app, store.log().get(0).id, SmsManager.RESULT_ERROR_NO_SERVICE);
        assertEquals(Store.FAILED, store.log().get(0).status);
        assertEquals(1, shadowOf(app.getSystemService(NotificationManager.class)).size());
        Robolectric.buildActivity(LogActivity.class).setup();
    }

    @Test public void editorSavesTypedTextAndHomeShowsIt() {
        RuleActivity a = Robolectric.buildActivity(RuleActivity.class).setup().get();
        a.senders.input.setText("Bank Mellat");
        a.save();
        assertEquals("destination is required", 0, store.rules().size());
        a.destinations.input.setText("abc");
        a.save();
        assertEquals(0, store.rules().size());
        a.destinations.input.setText("۰۹۳۵ ۰۰۰ ۰۰۰۰");
        a.save();
        assertTrue(a.isFinishing());
        Rule r = store.rules().get(0);
        assertEquals("09350000000", r.destinations.get(0).value);
        assertEquals("Bank Mellat", r.senders.get(0).value);
        Robolectric.buildActivity(MainActivity.class).setup();
        Robolectric.buildActivity(RuleActivity.class,
                new Intent().putExtra("id", r.id)).setup().recreate();
    }
}
