import { afterEach, expect, it } from "bun:test";

import { getLocale, overwriteGetLocale } from "#lib/paraglide/runtime.js";
import { refusalText } from "#lib/refusal-text.ts";
import { errorText } from "#src/routes/(app)/errors.ts";

const original = getLocale;
afterEach(() => overwriteGetLocale(original));

const banned = {
  status: 403,
  message: "This account has been suspended.",
  error: { details: { reason: "account_banned" } },
};
const unverified = { status: 403, message: "Email not verified", code: "EMAIL_NOT_VERIFIED" };
const locked = { status: 429, message: "Too many failed attempts. Try again in 9 minute(s)." };
const wrong = { status: 401, message: "Invalid email or password" };

it("repeats the server's words in English", () => {
  overwriteGetLocale(() => "en");
  expect([banned, unverified, locked, wrong].map((refusal) => refusalText(refusal, "fallback"))).toEqual([
    banned.message,
    unverified.message,
    locked.message,
    wrong.message,
  ]);
  expect(refusalText({ status: 500 }, "fallback")).toBe("fallback");
});

it("gives the reason in Urdu", () => {
  overwriteGetLocale(() => "ur");
  expect([banned, unverified, locked, wrong].map((refusal) => refusalText(refusal, "fallback"))).toEqual([
    "ایک منتظم نے آپ کا اکاؤنٹ معطل کر دیا ہے۔",
    "پہلے اپنے ای میل پتے کی تصدیق کریں۔ لنک آپ کے ان باکس میں ہے۔",
    "آپ نے بہت زیادہ درخواستیں بھیجی ہیں۔ کچھ دیر انتظار کر کے دوبارہ کوشش کریں۔",
    "fallback",
  ]);
});

it("does not show the browser's own error text", () => {
  expect(errorText(new TypeError("Failed to fetch"), "fallback")).toBe("fallback");
  expect(errorText(new DOMException("AbortError"), "fallback")).toBe("fallback");
  expect(errorText(new Error("Saved text"), "fallback")).toBe("Saved text");
});
