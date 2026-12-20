import { test } from "node:test";
import assert from "node:assert/strict";
import { OtpService } from "../src/access/otp.service.js";
import type { Database } from "../src/database/database.module.js";
import type { Response } from "express";

test("OTP delivery is fail closed and provider failures remove challenge", async () => {
  const saved = { ...process.env };
  const originalFetch = globalThis.fetch;
  let stored = false;
  const tx = {
    otpChallenge: {
      deleteMany: async () => {
        stored = false;
        return { count: 1 };
      },
      findUnique: async () => null,
      upsert: async () => {
        stored = true;
      },
    },
  };
  let eligible = true;
  let sends = 0;
  const db = {
    ...tx,
    administrator: {
      findFirst: async () => (eligible ? { id: "staff" } : null),
    },
    enrollment: { findFirst: async () => (eligible ? { id: "member" } : null) },
    $transaction: async (fn: (arg: typeof tx) => Promise<unknown>) => fn(tx),
  } as unknown as Database;
  const service = new OtpService(db);
  const res = { setHeader: () => {} } as unknown as Response;
  try {
    process.env.NODE_ENV = "production";
    process.env.C2T_OTP_DELIVERY = "local";
    await assert.rejects(
      service.request("admin", { contact: "test@c2t.test" }, res),
    );
    assert.equal(stored, false);
    process.env.C2T_OTP_DELIVERY = "resend";
    delete process.env.C2T_RESEND_API_KEY;
    await assert.rejects(
      service.request("admin", { contact: "test@c2t.test" }, res),
    );
    process.env.C2T_RESEND_API_KEY = "synthetic";
    process.env.C2T_OTP_FROM = "test@c2t.test";
    globalThis.fetch = async () => new Response(null, { status: 503 });
    const failed = await service.request(
      "admin",
      { contact: "test@c2t.test" },
      res,
    );
    assert.equal("localCode" in failed, false);
    assert.equal(stored, false);
    globalThis.fetch = async () => {
      sends++;
      return new Response(null, { status: 200 });
    };
    const result = await service.request(
      "admin",
      { contact: "test@c2t.test" },
      res,
    );
    assert.equal("localCode" in result, false);
    assert.equal(stored, true);
    assert.equal(sends, 1);
    eligible = false;
    const unknown = await service.request(
      "member",
      { contact: "missing@c2t.test" },
      res,
    );
    assert.equal(sends, 1);
    assert.equal("localCode" in unknown, false);
    await assert.rejects(
      service.request("member", { contact: "+66812345678" }, res),
      (e: Error) => e.message === "OTP_EMAIL_REQUIRED",
    );
    assert.equal(sends, 1);
  } finally {
    process.env = saved;
    globalThis.fetch = originalFetch;
  }
});
