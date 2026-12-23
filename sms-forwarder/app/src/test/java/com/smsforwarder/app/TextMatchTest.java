package com.smsforwarder.app;

import static org.junit.Assert.*;

import org.junit.Test;

public class TextMatchTest {
    @Test public void numberFormatsAreEqual() {
        for (String n : new String[]{"+989121234567", "00989121234567", "989121234567", "09121234567",
                "9121234567", "۰۹۱۲۱۲۳۴۵۶۷", "0912 123-4567"}) {
            assertTrue(n, TextMatch.senderMatches(n, "+989121234567"));
            assertTrue(n, TextMatch.senderMatches("09121234567", n));
        }
        assertTrue(TextMatch.sameNumber("07911123456", "+447911123456"));
        assertFalse(TextMatch.sameNumber("09121234567", "+989121234568"));
    }

    @Test public void shortCodes() {
        assertTrue(TextMatch.senderMatches("700717", "+98700717"));
        assertTrue(TextMatch.senderMatches("98700717", "98700717"));
        assertFalse(TextMatch.senderMatches("700717", "+987007171"));
        assertFalse(TextMatch.senderMatches("717", "+98700717"));
    }

    @Test public void namedSenders() {
        assertTrue(TextMatch.senderMatches("mellat", "Bank Mellat"));
        assertFalse(TextMatch.senderMatches("melli", "Bank Mellat"));
        assertFalse(TextMatch.senderMatches("700717", "Bank Mellat"));
    }

    @Test public void persianText() {
        assertTrue(TextMatch.contains("كد تاييد شما: ۱۲۳۴", "کد تایید"));
        assertTrue(TextMatch.contains("كد تاييد شما: ۱۲۳۴", "1234"));
        assertTrue(TextMatch.contains("می‌شود", "می شود"));
        assertFalse(TextMatch.contains("سلام", "  "));
    }
}
