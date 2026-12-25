import { describe, expect, it } from "vitest";
import { validateAttributes } from "@/domain/attributes";
import { availableQuantity, peakAllocation } from "@/domain/availability";
import { centsToDecimalString, multiplyCents, parseMadToCents, sumCents } from "@/domain/money";
import { displayPrice, estimateRental } from "@/domain/pricing";
import {
  businessMachine,
  productMachine,
  quoteMachine,
  requestMachine,
  reservationMachine,
  TransitionError,
} from "@/domain/state-machines";
import {
  DURATION,
  intervalsOverlap,
  utcToZonedLocalInput,
  validateRentalInterval,
  zonedLocalToUtc,
} from "@/domain/time";
import { normalizeText, slugify, tokenizeQuery } from "@/lib/normalize";

const at = (iso: string) => new Date(iso);

describe("money", () => {
  it("parses MAD amounts into integer centimes without floats", () => {
    expect(parseMadToCents("1250")).toBe(125000);
    expect(parseMadToCents("1 250,50")).toBe(125050);
    expect(parseMadToCents("0.1")).toBe(10);
    expect(parseMadToCents("19,99 DH")).toBe(1999);
    expect(parseMadToCents("-5")).toBeNull();
    expect(parseMadToCents("1.234")).toBeNull();
    expect(parseMadToCents("abc")).toBeNull();
    expect(parseMadToCents("")).toBeNull();
  });
  it("formats and sums centimes", () => {
    expect(centsToDecimalString(125050)).toBe("1250.50");
    expect(centsToDecimalString(30000)).toBe("300");
    expect(sumCents([10, 20, 30])).toBe(60);
    expect(() => sumCents([1.5])).toThrow();
    expect(multiplyCents(1999, 3)).toBe(5997);
  });
});

describe("pricing estimate", () => {
  const start = at("2026-06-01T08:00:00Z");
  it("uses the cheapest unit combination", () => {
    const prices = [
      { unit: "hour" as const, amountCents: 5000 },
      { unit: "day" as const, amountCents: 30000 },
    ];
    // 5 hours: 5 × 50 = 250 MAD < 1 day 300 MAD
    expect(estimateRental(prices, start, new Date(start.getTime() + 5 * DURATION.hour), 1)?.totalCents).toBe(25000);
    // 10 hours: one day (300) < 10 × 50 (500)
    expect(estimateRental(prices, start, new Date(start.getTime() + 10 * DURATION.hour), 1)?.totalCents).toBe(30000);
    // 26 hours: 1 day + 2 hours = 400 MAD (< 2 days = 600)
    const e = estimateRental(prices, start, new Date(start.getTime() + 26 * DURATION.hour), 1)!;
    expect(e.totalCents).toBe(40000);
    expect(e.lines).toEqual([
      { unit: "day", count: 1, unitAmountCents: 30000, amountCents: 30000 },
      { unit: "hour", count: 2, unitAmountCents: 5000, amountCents: 10000 },
    ]);
  });
  it("combines weeks and days and multiplies by quantity", () => {
    const prices = [
      { unit: "day" as const, amountCents: 10000 },
      { unit: "week" as const, amountCents: 50000 },
    ];
    // 9 days: 1 week + 2 days = 700 MAD (< 9 days = 900, < 2 weeks = 1000); × 3 units
    const e = estimateRental(prices, start, new Date(start.getTime() + 9 * DURATION.day), 3)!;
    expect(e.perUnitCents).toBe(70000);
    expect(e.totalCents).toBe(210000);
  });
  it("rounds partial units up and applies minimum duration", () => {
    const prices = [{ unit: "day" as const, amountCents: 20000 }];
    expect(estimateRental(prices, start, new Date(start.getTime() + 25 * DURATION.hour), 1)?.totalCents).toBe(40000);
    const shortWithMin = estimateRental(prices, start, new Date(start.getTime() + 2 * DURATION.hour), 1, 48);
    expect(shortWithMin?.totalCents).toBe(40000);
  });
  it("returns null for quote-only or invalid input", () => {
    expect(estimateRental([], start, new Date(start.getTime() + DURATION.day), 1)).toBeNull();
    expect(estimateRental([{ unit: "day", amountCents: 100 }], start, start, 1)).toBeNull();
    expect(estimateRental([{ unit: "day", amountCents: 100 }], start, new Date(start.getTime() + 1), 0)).toBeNull();
  });
  it("chooses the display price", () => {
    expect(displayPrice([{ unit: "week", amountCents: 1 }, { unit: "hour", amountCents: 2 }])?.unit).toBe("hour");
    expect(displayPrice([])).toBeNull();
  });
});

describe("time zones (Africa/Casablanca)", () => {
  it("converts local Moroccan time to UTC with the correct seasonal offset", () => {
    // Morocco is UTC+1 outside Ramadan.
    expect(zonedLocalToUtc("2026-06-01T10:00")?.toISOString()).toBe("2026-06-01T09:00:00.000Z");
    expect(zonedLocalToUtc("2026-12-01T10:00")?.toISOString()).toBe("2026-12-01T09:00:00.000Z");
    // Ramadan 2026 (≈ 15 Feb – 22 Mar 2026): Morocco switches to UTC+0.
    expect(zonedLocalToUtc("2026-03-01T10:00")?.toISOString()).toBe("2026-03-01T10:00:00.000Z");
  });
  it("round-trips local input values", () => {
    const d = zonedLocalToUtc("2026-07-15T18:30")!;
    expect(utcToZonedLocalInput(d)).toBe("2026-07-15T18:30");
  });
  it("rejects malformed values", () => {
    expect(zonedLocalToUtc("2026-02-31T10:00")).toBeNull();
    expect(zonedLocalToUtc("not-a-date")).toBeNull();
    expect(zonedLocalToUtc("2026-01-01T25:00")).toBeNull();
  });
});

describe("rental interval validation", () => {
  const now = at("2026-05-01T10:00:00Z");
  it("accepts a valid interval", () => {
    expect(validateRentalInterval(at("2026-05-02T10:00:00Z"), at("2026-05-03T10:00:00Z"), { now })).toBeNull();
  });
  it("rejects invalid intervals", () => {
    expect(validateRentalInterval(null, at("2026-05-03T10:00:00Z"), { now })).toBe("invalid_dates");
    expect(validateRentalInterval(at("2026-05-03T10:00:00Z"), at("2026-05-03T10:00:00Z"), { now })).toBe(
      "end_before_start",
    );
    expect(validateRentalInterval(at("2026-04-01T10:00:00Z"), at("2026-04-03T10:00:00Z"), { now })).toBe(
      "start_in_past",
    );
    expect(validateRentalInterval(at("2026-05-02T10:00:00Z"), at("2027-06-03T10:00:00Z"), { now })).toBe("too_long");
    expect(validateRentalInterval(at("2029-05-02T10:00:00Z"), at("2029-05-03T10:00:00Z"), { now })).toBe(
      "too_far_ahead",
    );
    expect(
      validateRentalInterval(at("2026-05-02T10:00:00Z"), at("2026-05-02T12:00:00Z"), { now, minRentalHours: 4 }),
    ).toBe("below_minimum");
  });
  it("treats intervals as half-open", () => {
    expect(intervalsOverlap(at("2026-01-01"), at("2026-01-02"), at("2026-01-02"), at("2026-01-03"))).toBe(false);
    expect(intervalsOverlap(at("2026-01-01"), at("2026-01-03"), at("2026-01-02"), at("2026-01-04"))).toBe(true);
  });
});

describe("availability (peak allocation)", () => {
  const d = (day: number) => at(`2026-06-${String(day).padStart(2, "0")}T00:00:00Z`);
  it("uses the peak, not the sum, of overlapping allocations", () => {
    // Two consecutive rentals of 1 unit each do not overlap each other.
    const allocations = [
      { quantity: 1, start: d(1), end: d(3) },
      { quantity: 1, start: d(3), end: d(5) },
    ];
    expect(peakAllocation(allocations, d(2), d(4))).toBe(1);
    expect(availableQuantity({ totalQuantity: 2, unavailableQuantity: 0 }, allocations, d(2), d(4))).toBe(1);
  });
  it("accounts for simultaneous allocations and out-of-service units", () => {
    const allocations = [
      { quantity: 40, start: d(1), end: d(10) },
      { quantity: 50, start: d(5), end: d(6) },
      { quantity: 5, start: d(20), end: d(21) },
    ];
    expect(peakAllocation(allocations, d(1), d(30))).toBe(90);
    expect(availableQuantity({ totalQuantity: 100, unavailableQuantity: 4 }, allocations, d(4), d(7))).toBe(6);
    expect(availableQuantity({ totalQuantity: 100, unavailableQuantity: 4 }, allocations, d(11), d(19))).toBe(96);
  });
});

describe("state machines", () => {
  it("allows only documented request transitions per actor", () => {
    expect(requestMachine.can("pending", "confirmed", "business")).toBe(true);
    expect(requestMachine.can("pending", "confirmed", "customer")).toBe(false);
    expect(requestMachine.can("quoted", "confirmed", "customer")).toBe(true);
    expect(requestMachine.can("rejected", "pending", "business")).toBe(false);
    expect(requestMachine.can("confirmed", "cancelled", "customer")).toBe(false);
    expect(() => requestMachine.assert("expired", "confirmed", "business")).toThrow(TransitionError);
  });
  it("enforces quote, reservation, product and business lifecycles", () => {
    expect(quoteMachine.can("sent", "accepted", "customer")).toBe(true);
    expect(quoteMachine.can("sent", "accepted", "business")).toBe(false);
    expect(quoteMachine.can("accepted", "declined", "customer")).toBe(false);
    expect(reservationMachine.can("confirmed", "in_progress", "business")).toBe(true);
    expect(reservationMachine.can("in_progress", "cancelled", "customer")).toBe(false);
    expect(reservationMachine.can("completed", "confirmed", "business")).toBe(false);
    expect(productMachine.can("draft", "published", "business")).toBe(false);
    expect(productMachine.can("pending_review", "published", "admin")).toBe(true);
    expect(productMachine.can("pending_review", "published", "business")).toBe(false);
    expect(businessMachine.can("draft", "approved", "business")).toBe(false);
    expect(businessMachine.can("submitted", "approved", "admin")).toBe(true);
    expect(businessMachine.targets("approved", "admin")).toEqual(["suspended"]);
  });
});

describe("attribute validation", () => {
  const defs = [
    { key: "brand", type: "text" as const, isRequired: true, options: [] },
    { key: "capacity", type: "number" as const, isRequired: false, options: [] },
    { key: "waterproof", type: "boolean" as const, isRequired: false, options: [] },
    { key: "color", type: "select" as const, isRequired: false, options: [{ value: "white" }, { value: "black" }] },
  ];
  it("types values, rejects invalid ones and drops unknown keys", () => {
    const { values, errors } = validateAttributes(defs, {
      brand: "Sony",
      capacity: "4,5",
      waterproof: "on",
      color: "white",
      injected: "x",
    });
    expect(values).toEqual({ brand: "Sony", capacity: 4.5, waterproof: true, color: "white" });
    expect(errors).toEqual({});
    const bad = validateAttributes(defs, { color: "purple", capacity: "abc" });
    expect(bad.errors).toEqual({ brand: "required", capacity: "invalid", color: "invalid" });
  });
});

describe("text normalisation", () => {
  it("is accent and case insensitive", () => {
    expect(normalizeText("Écran Projecteur")).toBe("ecran projecteur");
    expect(normalizeText("Tente  4-places!")).toBe("tente 4 places");
  });
  it("normalises Arabic for practical search", () => {
    // "kursi" with harakat and different alef/ya forms
    expect(normalizeText("كُرْسِيّ")).toBe(normalizeText("كرسي"));
    expect(normalizeText("إضاءة")).toBe(normalizeText("اضاءه"));
    expect(normalizeText("مستشفى")).toBe("مستشفي");
    expect(normalizeText("٣ كراسي")).toBe("3 كراسي");
  });
  it("tokenises queries and builds slugs", () => {
    expect(tokenizeQuery("Caméra caméra 4K a")).toEqual(["camera", "4k"]);
    expect(slugify("Chaise Napoléon blanche")).toBe("chaise-napoleon-blanche");
    expect(slugify("خيمة", "annonce")).toBe("annonce");
  });
});
