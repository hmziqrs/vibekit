import { afterEach, expect, it } from "bun:test";

import { getLocale, overwriteGetLocale } from "#lib/paraglide/runtime.js";
import { registerSchema } from "#lib/domains/auth/contract.ts";
import { contactSchema } from "#lib/domains/contact/contract.ts";

const original = getLocale;
afterEach(() => overwriteGetLocale(original));

const messagesOf = (schema: typeof contactSchema | typeof registerSchema, value: unknown): string[] =>
  schema.safeParse(value).error?.issues.map((issue) => issue.message) ?? [];

const contact = { email: "a", message: "short", name: "", subject: "" };

it("explains a refused form in the visitor's language", () => {
  overwriteGetLocale(() => "en");
  expect(messagesOf(contactSchema, contact)).toEqual([
    "Please enter a valid email address",
    "Message must be at least 10 characters",
    "Name is required",
    "Subject is required",
  ]);
  overwriteGetLocale(() => "ur");
  expect(messagesOf(contactSchema, contact)).toEqual([
    "درست ای میل پتا درج کریں",
    "پیغام کم از کم 10 حروف کا ہونا چاہیے",
    "نام درج کریں",
    "موضوع درج کریں",
  ]);
  const passwords = { confirmPassword: "Abcdefg2", email: "ada@example.com", name: "Ada", password: "Abcdefg1" };
  expect(messagesOf(registerSchema, passwords)).toEqual(["پاس ورڈ آپس میں نہیں ملتے"]);
});
