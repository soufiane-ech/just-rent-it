/** Serializable result of a Server Action, consumed by <ActionForm>. Codes are i18n keys. */
export type ActionState = {
  ok: boolean;
  /** errors.<code> */
  error?: string;
  /** field → validation.<code> */
  fieldErrors?: Record<string, string>;
  /** success.<code> */
  message?: string;
  /** Incremented on every submission so clients can react to repeated identical results. */
  nonce?: number;
  data?: Record<string, string | number | boolean | null>;
} | null;
