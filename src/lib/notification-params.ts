/**
 * Every placeholder that notification and email messages may use. Missing values render as empty
 * strings, so a template can never fail because a payload lacks a field. Enforced by
 * tests/unit/i18n.test.ts.
 */
export const NOTIFICATION_PARAM_DEFAULTS = {
  reference: "",
  businessName: "",
  productTitle: "",
  rating: "",
  reservationReference: "",
} as const;
