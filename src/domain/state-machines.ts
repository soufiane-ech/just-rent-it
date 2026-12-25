/**
 * Formal state machines. Every status change in the services goes through `assertTransition`,
 * and the UPDATE statements additionally guard on the expected current status
 * (`WHERE status = <from>`), which makes concurrent/double submissions safe.
 * See docs/DATABASE.md § State machines for the documented diagrams.
 */
export type Actor = "customer" | "business" | "admin" | "system";

type Machine<S extends string> = Readonly<Partial<Record<S, Readonly<Partial<Record<S, readonly Actor[]>>>>>>;

export class TransitionError extends Error {
  constructor(
    public readonly machine: string,
    public readonly from: string,
    public readonly to: string,
    public readonly actor: Actor,
  ) {
    super(`Invalid ${machine} transition ${from} → ${to} by ${actor}`);
    this.name = "TransitionError";
  }
}

function can<S extends string>(m: Machine<S>, from: S, to: S, actor: Actor): boolean {
  return m[from]?.[to]?.includes(actor) ?? false;
}

function make<S extends string>(name: string, m: Machine<S>) {
  return {
    name,
    can: (from: S, to: S, actor: Actor) => can(m, from, to, actor),
    assert: (from: S, to: S, actor: Actor) => {
      if (!can(m, from, to, actor)) throw new TransitionError(name, from, to, actor);
    },
    targets: (from: S, actor: Actor): S[] =>
      Object.entries(m[from] ?? {})
        .filter(([, actors]) => (actors as readonly Actor[]).includes(actor))
        .map(([to]) => to as S),
  };
}

// --- Rental request --------------------------------------------------------
export type RequestStatus = "pending" | "info_requested" | "quoted" | "confirmed" | "rejected" | "cancelled" | "expired";

export const requestMachine = make<RequestStatus>("request", {
  pending: {
    confirmed: ["business"], // business accepts → reservation created atomically
    quoted: ["business"], // business sends a quote (incl. alternative dates / quantity)
    info_requested: ["business"],
    rejected: ["business"],
    cancelled: ["customer"],
    expired: ["system"],
  },
  info_requested: {
    pending: ["customer"], // customer answered
    confirmed: ["business"],
    quoted: ["business"],
    rejected: ["business"],
    cancelled: ["customer"],
    expired: ["system"],
  },
  quoted: {
    quoted: ["business"], // revised quote (the previous one is withdrawn in the same transaction)
    confirmed: ["customer"], // customer accepts the quote → reservation created atomically
    pending: ["customer", "business"], // quote declined / withdrawn → back to negotiation
    rejected: ["business"],
    cancelled: ["customer"],
    expired: ["system"],
  },
});

export const OPEN_REQUEST_STATUSES: RequestStatus[] = ["pending", "info_requested", "quoted"];

// --- Quote -----------------------------------------------------------------
export type QuoteStatus = "sent" | "accepted" | "declined" | "expired" | "withdrawn";

export const quoteMachine = make<QuoteStatus>("quote", {
  sent: {
    accepted: ["customer"],
    declined: ["customer"],
    withdrawn: ["business"],
    expired: ["system"],
  },
});

// --- Reservation -----------------------------------------------------------
export type ReservationStatus = "confirmed" | "in_progress" | "completed" | "cancelled";

export const reservationMachine = make<ReservationStatus>("reservation", {
  confirmed: {
    in_progress: ["business"], // handover / delivery recorded
    cancelled: ["business", "customer", "admin"],
    completed: ["business"], // short rentals: returned without separate handover record
  },
  in_progress: {
    completed: ["business"], // return recorded
    cancelled: ["admin"],
  },
});

/** Statuses that hold stock. */
export const ALLOCATING_RESERVATION_STATUSES: ReservationStatus[] = ["confirmed", "in_progress"];

// --- Product ---------------------------------------------------------------
export type ProductStatus = "draft" | "pending_review" | "published" | "rejected" | "unpublished" | "archived";

export const productMachine = make<ProductStatus>("product", {
  draft: { pending_review: ["business"], archived: ["business"] },
  pending_review: {
    published: ["admin"],
    rejected: ["admin"],
    draft: ["business"], // withdraw submission
  },
  rejected: { draft: ["business"], pending_review: ["business"], archived: ["business"] },
  published: { unpublished: ["business", "admin"], archived: ["business"] },
  // Republishing a previously approved listing does not require a new review.
  unpublished: { published: ["business"], pending_review: ["business"], archived: ["business"] },
  archived: { draft: ["business"] },
});

// --- Business --------------------------------------------------------------
export type BusinessStatus = "draft" | "submitted" | "under_review" | "approved" | "rejected" | "suspended";

export const businessMachine = make<BusinessStatus>("business", {
  draft: { submitted: ["business"] },
  submitted: { under_review: ["admin"], approved: ["admin"], rejected: ["admin"] },
  under_review: { approved: ["admin"], rejected: ["admin"] },
  rejected: { submitted: ["business"] }, // resubmission after corrections
  approved: { suspended: ["admin"] },
  suspended: { approved: ["admin"] }, // reactivation
});
