import { describe, expect, it } from "vitest";
import { torobPayReturnQuery } from "./torobpay-return";

const FORM = "application/x-www-form-urlencoded";
const ID = "a1b2c3d4e5f60718293a4b5c";

describe("Torob Pay return POST -> GET query", () => {
  it("keeps only a well-formed transactionId and state", () => {
    expect(torobPayReturnQuery(FORM, `transactionId=${ID}&state=OK&amount=26000000`).toString()).toBe(`transactionId=${ID}&state=OK`);
    expect(torobPayReturnQuery(`${FORM}; charset=UTF-8`, `state=FAILED&transactionId=${ID}`).toString()).toBe(`transactionId=${ID}&state=FAILED`);
  });

  it("anything else gives an empty query (invalid return)", () => {
    for (const [type, body] of [
      ["application/json", JSON.stringify({ transactionId: ID, state: "OK" })],
      [null, `transactionId=${ID}&state=OK`],
      [FORM, `transactionId=${ID}&state=PAID`],
      [FORM, `transactionId=txn-001&state=OK`],
      [FORM, `transactionId=${ID}%0d%0aLocation:x&state=OK`],
      [FORM, `transactionId=${ID}&state=OK&pad=${"x".repeat(5000)}`],
    ] as const) expect(torobPayReturnQuery(type, body).toString()).toBe("");
  });
});
