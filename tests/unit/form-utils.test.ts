import { extractFormError, getFieldError } from "#lib/form-utils.ts";
import { describe, expect, it } from "bun:test";

describe(extractFormError, () => {
  it("extracts string form error", () => {
    expect(extractFormError({ form: "Email is required" })).toBe("Email is required");
  });

  it("returns undefined for non-string form", () => {
    expect(extractFormError({ form: { nested: true } })).toBeUndefined();
  });

  it("returns undefined for null", () => {
    expect(extractFormError(null)).toBeUndefined();
  });

  it("returns undefined for undefined", () => {
    expect(extractFormError(undefined)).toBeUndefined();
  });

  it("returns undefined for string error", () => {
    expect(extractFormError("Something went wrong")).toBeUndefined();
  });

  it("returns undefined for Error instance", () => {
    expect(extractFormError(new Error("fail"))).toBeUndefined();
  });
});

describe(getFieldError, () => {
  it("returns first error message", () => {
    const errors = [{ message: "Required" }, { message: "Too long" }] as never;
    expect(getFieldError(errors)).toBe("Required");
  });

  it("returns undefined for empty array", () => {
    expect(getFieldError([])).toBeUndefined();
  });

  it("returns undefined for single error with empty message", () => {
    const errors = [{ message: "" }] as never;
    expect(getFieldError(errors)).toBe("");
  });

  it("ignores second error", () => {
    const errors = [{ message: "First" }, { message: "Second" }] as never;
    expect(getFieldError(errors)).toBe("First");
  });
});
