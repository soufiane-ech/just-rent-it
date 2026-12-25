/**
 * FICTIONAL demonstration data for local development and staging demos. NEVER for production.
 *
 *   npm run db:seed:dev
 *
 * Safety:
 *  - refuses to run when NODE_ENV=production;
 *  - refuses non-local APP_URL / database hosts unless JRI_ALLOW_DEMO_SEED=true (staging demos);
 *  - every account uses the reserved example.com domain and every name is labelled "Démo";
 *  - runs once: aborts if demo accounts already exist.
 *
 * The flows (requests, quotes, reservations, reviews, messages, availability blocks) go through the
 * REAL services, so business rules, the anti-overbooking trigger and RLS are exercised. Steps that
 * belong to an administrator (business approval, listing moderation) are applied directly and
 * recorded in the audit log as `seed.*` actions by the `system` actor — the seed never creates an
 * administrator (use `npm run admin:grant`).
 *
 * Requires reference data first: `npm run db:seed:reference`.
 * Run through tsx with tsconfig.scripts.json so server modules (`server-only`) can be imported.
 */
import { randomBytes, randomUUID } from "node:crypto";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

function guard() {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed demo data with NODE_ENV=production.");
  const allow = process.env.JRI_ALLOW_DEMO_SEED === "true";
  const local = (u: string | undefined) => !!u && /(localhost|127\.0\.0\.1|\[::1\])/.test(u);
  if (!allow && (!local(process.env.APP_URL) || !local(process.env.DATABASE_URL))) {
    throw new Error("Refusing to seed demo data on a non-local APP_URL/DATABASE_URL. Set JRI_ALLOW_DEMO_SEED=true for a staging demo.");
  }
}

const DEMO_DOMAIN = "example.com";
const email = (local: string) => `${local}.demo@${DEMO_DOMAIN}`;

/** Local wall-clock datetime string (Africa/Casablanca) N days from today at a given hour. */
function localAt(daysFromNow: number, hour: number) {
  const d = new Date(Date.now() + daysFromNow * 86_400_000);
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  return `${ymd}T${String(hour).padStart(2, "0")}:00`;
}

async function main() {
  guard();
  const [{ db }, schema, { hashPassword }, sharp, { eq, inArray }] = await Promise.all([
    import("@/server/db"),
    import("@/server/db/schema"),
    import("better-auth/crypto"),
    import("sharp").then((m) => m.default),
    import("drizzle-orm"),
  ]);
  const { businessCapabilities } = await import("@/domain/permissions");
  const v = await import("@/server/validation");
  const products = await import("@/server/services/products");
  const biz = await import("@/server/services/businesses");
  const requests = await import("@/server/services/requests");
  const quotes = await import("@/server/services/quotes");
  const reservations = await import("@/server/services/reservations");
  const reviews = await import("@/server/services/reviews");
  const messaging = await import("@/server/services/messaging");
  const availability = await import("@/server/services/availability");
  const favorites = await import("@/server/services/favorites");
  const { audit } = await import("@/server/audit");
  type Viewer = import("@/server/auth/session").Viewer;
  type BusinessContext = import("@/server/auth/session").BusinessContext;

  const existing = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email("salma")));
  if (existing.length) {
    console.log("Demo data already present (salma.demo@example.com exists). Recreate the dev database to reseed.");
    return;
  }
  const [anyCity] = await db.select({ id: schema.cities.id }).from(schema.cities).limit(1);
  if (!anyCity) throw new Error("No reference data. Run `npm run db:seed:reference` first.");

  const password = process.env.SEED_DEMO_PASSWORD || randomBytes(9).toString("base64url");
  const hash = await hashPassword(password);

  async function user(local: string, name: string, accountType: "customer" | "professional", phone: string | null): Promise<Viewer> {
    const id = randomUUID().replace(/-/g, "");
    await db.insert(schema.users).values({ id, name, email: email(local), emailVerified: true, accountType, phone, locale: "fr" });
    await db.insert(schema.accounts).values({ id: randomUUID().replace(/-/g, ""), accountId: id, providerId: "credential", userId: id, password: hash });
    return { id, name, email: email(local), role: "user", accountType, locale: "fr", phone, emailVerified: true, twoFactorEnabled: false, image: null };
  }

  const cityId = async (slug: string) => (await db.select({ id: schema.cities.id }).from(schema.cities).where(eq(schema.cities.slug, slug)))[0]!.id;
  const categoryIds = async (slugs: string[]) => {
    const rows = await db.select({ id: schema.categories.id, slug: schema.categories.slug }).from(schema.categories).where(inArray(schema.categories.slug, slugs));
    return Object.fromEntries(rows.map((r) => [r.slug, r.id])) as Record<string, string>;
  };

  async function demoImage(label: string, hue: number) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="hsl(${hue},45%,38%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360},50%,22%)"/>
      </linearGradient></defs>
      <rect width="1600" height="1200" fill="url(#g)"/>
      <text x="800" y="560" font-family="Arial, sans-serif" font-size="88" font-weight="700" fill="#fff" text-anchor="middle">${label.replace(/[<&>]/g, "")}</text>
      <text x="800" y="680" font-family="Arial, sans-serif" font-size="48" fill="#ffffffcc" text-anchor="middle">Photo de démonstration</text>
    </svg>`;
    const png = await sharp(Buffer.from(svg)).png().toBuffer();
    return new File([new Uint8Array(png)], "demo.png", { type: "image/png" });
  }

  /** Admin-side steps, recorded honestly as seed actions by the system actor. */
  async function approveBusiness(businessId: string) {
    await db.transaction(async (tx) => {
      const now = new Date();
      await tx.update(schema.businesses).set({ status: "approved", approvedAt: now, updatedAt: now }).where(eq(schema.businesses.id, businessId));
      await tx.insert(schema.businessStatusEvents).values({ businessId, actorId: null, fromStatus: "submitted", toStatus: "approved", note: "Données de démonstration" });
      const [plan] = await tx.select({ id: schema.subscriptionPlans.id }).from(schema.subscriptionPlans).where(eq(schema.subscriptionPlans.isDefault, true));
      if (plan) await tx.insert(schema.businessSubscriptions).values({ businessId, planId: plan.id, status: "complimentary", currentPeriodStart: now }).onConflictDoNothing();
      await audit({ actorId: null, actorRole: "system", action: "seed.business.approved", targetType: "business", targetId: businessId }, tx);
    });
  }
  async function publishProduct(productId: string) {
    const now = new Date();
    await db.update(schema.products).set({ status: "published", approvedAt: now, publishedAt: now, updatedAt: now }).where(eq(schema.products.id, productId));
    await audit({ actorId: null, actorRole: "system", action: "seed.product.published", targetType: "product", targetId: productId });
  }
  async function ctxFor(owner: Viewer, businessId: string): Promise<BusinessContext> {
    const [b] = await db.select().from(schema.businesses).where(eq(schema.businesses.id, businessId));
    return { viewer: owner, business: b!, memberRole: "owner", can: businessCapabilities(b!.status) };
  }

  type ProductSeed = {
    title: string;
    description: string;
    category: string;
    city: string;
    prices: { hour?: string; day?: string; week?: string } | "quote";
    quantity: number;
    deposit?: string;
    condition?: "new" | "like_new" | "good" | "fair";
    delivery?: boolean;
    attrs?: Record<string, string>;
    hue: number;
  };
  async function product(ctx: BusinessContext, cats: Record<string, string>, p: ProductSeed) {
    const priced = p.prices !== "quote";
    const input = v.productSchema.parse({
      title: p.title,
      description: p.description,
      categoryId: cats[p.category],
      cityId: await cityId(p.city),
      condition: p.condition ?? "good",
      pricingMode: priced ? "priced" : "quote",
      priceHour: priced ? (p.prices as { hour?: string }).hour : undefined,
      priceDay: priced ? (p.prices as { day?: string }).day : undefined,
      priceWeek: priced ? (p.prices as { week?: string }).week : undefined,
      totalQuantity: String(p.quantity),
      unavailableQuantity: "0",
      deposit: p.deposit,
      pickupAvailable: "on",
      deliveryAvailable: p.delivery ? "on" : undefined,
      deliveryInfo: p.delivery ? "Livraison dans la ville et ses environs, frais selon distance." : undefined,
    });
    const id = await products.createProduct(ctx, input, p.attrs ?? {});
    await products.addProductImage(ctx, id, await demoImage(p.title.split(" ").slice(0, 3).join(" "), p.hue), `${p.title} (photo de démonstration)`);
    await publishProduct(id);
    return id;
  }

  // ---------------------------------------------------------------- accounts
  const salma = await user("salma", "Salma Démo", "customer", "0612345678");
  const youssef = await user("youssef", "Youssef Démo", "customer", null);
  const karim = await user("karim", "Karim Démo", "professional", "0661000001");
  const nadia = await user("nadia", "Nadia Démo", "professional", "0661000002");
  const omar = await user("omar", "Omar Démo", "professional", "0661000003");

  const cats = await categoryIds([
    "evenementiel", "tentes-chapiteaux", "mobilier-evenementiel", "son-lumiere-video", "sonorisation", "eclairage",
    "btp-chantier", "betonnieres", "echafaudages", "groupes-electrogenes", "outillage", "electroportatif", "nettoyage",
  ]);

  // ---------------------------------------------------------------- businesses
  const atlasId = await biz.saveBusinessProfile(
    karim,
    v.businessProfileSchema.parse({
      name: "Atlas Événements (démo)",
      description: "[DÉMO — entreprise fictive] Location de tentes, mobilier et sonorisation pour mariages, fêtes et séminaires à Marrakech et sa région.",
      cityId: await cityId("marrakech"),
      address: "Quartier fictif, Marrakech",
      serviceArea: "Marrakech et 60 km alentour",
      publicPhone: "0661000001",
      whatsappPhone: "0661000001",
      rentalConditions: "Caution demandée à la remise du matériel. Pièce d’identité obligatoire. Retour la veille au soir ou le lendemain matin.",
      contactPersonName: "Karim Démo",
      professionalEmail: email("karim"),
      professionalPhone: "0661000001",
      categoryIds: [cats["evenementiel"], cats["son-lumiere-video"]],
      hours: { mon: { open: "09:00", close: "19:00" }, tue: { open: "09:00", close: "19:00" }, wed: { open: "09:00", close: "19:00" }, thu: { open: "09:00", close: "19:00" }, fri: { open: "09:00", close: "12:30" }, sat: { open: "09:00", close: "18:00" }, sun: null },
    }),
  );
  const chantierId = await biz.saveBusinessProfile(
    nadia,
    v.businessProfileSchema.parse({
      name: "Chantier Pro Casablanca (démo)",
      description: "[DÉMO — entreprise fictive] Bétonnières, échafaudages, groupes électrogènes et outillage professionnel à la journée ou à la semaine.",
      cityId: await cityId("casablanca"),
      serviceArea: "Grand Casablanca, Mohammedia, Berrechid",
      publicPhone: "0661000002",
      rentalConditions: "Matériel vérifié avant chaque location. Caution par chèque ou espèces. Transport possible sur devis.",
      contactPersonName: "Nadia Démo",
      professionalEmail: email("nadia"),
      professionalPhone: "0661000002",
      categoryIds: [cats["btp-chantier"], cats["outillage"]],
    }),
  );
  const pendingId = await biz.saveBusinessProfile(
    omar,
    v.businessProfileSchema.parse({
      name: "Rabat Matériel (démo, en attente)",
      description: "[DÉMO — entreprise fictive] Location d’outillage à Rabat et Salé. Dossier soumis, en attente de vérification par l’administration.",
      cityId: await cityId("rabat"),
      publicPhone: "0661000003",
      contactPersonName: "Omar Démo",
      professionalEmail: email("omar"),
      professionalPhone: "0661000003",
      categoryIds: [cats["outillage"]],
    }),
  );
  for (const [owner, id] of [[karim, atlasId], [nadia, chantierId], [omar, pendingId]] as const) {
    await biz.submitBusinessForReview(await ctxFor(owner, id));
  }
  await approveBusiness(atlasId);
  await approveBusiness(chantierId);
  const atlas = await ctxFor(karim, atlasId);
  const chantier = await ctxFor(nadia, chantierId);

  // ---------------------------------------------------------------- listings
  const tent = await product(atlas, cats, { title: "Tente de réception 10 × 20 m", description: "Tente blanche pour 150 personnes debout ou 100 assises. Montage et démontage par notre équipe.", category: "tentes-chapiteaux", city: "marrakech", prices: { day: "4500", week: "22000" }, quantity: 2, deposit: "5000", delivery: true, attrs: { capacity_people: "150", surface_m2: "200" }, hue: 30 });
  const chairs = await product(atlas, cats, { title: "Chaise Napoléon blanche", description: "Chaise en résine blanche, idéale pour mariages et cérémonies. Prix à l’unité.", category: "mobilier-evenementiel", city: "marrakech", prices: { day: "15" }, quantity: 300, condition: "like_new", delivery: true, hue: 200 });
  const sono = await product(atlas, cats, { title: "Pack sonorisation 2 × 1000 W", description: "Deux enceintes amplifiées, table de mixage 8 voies, deux micros sans fil et pieds. Technicien en option.", category: "sonorisation", city: "marrakech", prices: { day: "1200", week: "6000" }, quantity: 3, deposit: "3000", attrs: { power_w: "2000", with_technician: "false" }, hue: 260 });
  await product(atlas, cats, { title: "Éclairage d’ambiance LED (lot de 12)", description: "Projecteurs LED RGB sur batterie, télécommande DMX. Parfait pour salles et jardins.", category: "eclairage", city: "marrakech", prices: "quote", quantity: 4, hue: 300 });
  const mixer = await product(chantier, cats, { title: "Bétonnière électrique 350 L", description: "Bétonnière professionnelle 350 litres, moteur électrique 230 V. Nettoyée et vérifiée avant chaque location.", category: "betonnieres", city: "casablanca", prices: { day: "250", week: "1300" }, quantity: 4, deposit: "2000", condition: "good", delivery: true, attrs: { capacity_l: "350", power_source: "electric", weight: "160" }, hue: 25 });
  await product(chantier, cats, { title: "Échafaudage roulant 6 m", description: "Échafaudage aluminium roulant, hauteur de travail 6 m, garde-corps inclus.", category: "echafaudages", city: "casablanca", prices: { day: "180", week: "900" }, quantity: 6, deposit: "1500", attrs: { working_height: "6" }, hue: 210 });
  await product(chantier, cats, { title: "Groupe électrogène diesel 20 kVA", description: "Groupe insonorisé, autonomie 10 h. Idéal chantiers et événements.", category: "groupes-electrogenes", city: "mohammedia", prices: { day: "900", week: "4500" }, quantity: 2, deposit: "6000", delivery: true, attrs: { power_kva: "20", power_source: "diesel" }, hue: 120 });
  await product(chantier, cats, { title: "Perforateur burineur SDS-Max", description: "Perforateur 1500 W avec coffret de forets et burins. Usage béton et maçonnerie.", category: "electroportatif", city: "casablanca", prices: { hour: "40", day: "150" }, quantity: 5, condition: "like_new", attrs: { power_source: "electric" }, hue: 0 });
  await product(chantier, cats, { title: "Nettoyeur haute pression 200 bars", description: "Nettoyeur eau froide 200 bars, enrouleur 15 m, lance turbo.", category: "nettoyage", city: "berrechid", prices: { day: "200" }, quantity: 2, attrs: { power_source: "electric" }, hue: 190 });

  // Off-platform rental blocking stock (calendar demo).
  await availability.createBlock(chantier, v.blockSchema.parse({ productId: mixer, kind: "external_reservation", quantity: "1", startsAt: localAt(3, 8), endsAt: localAt(6, 18), note: "Client fidèle hors plateforme (démo)" }));

  // ---------------------------------------------------------------- customer journeys
  const idem = () => randomBytes(12).toString("hex");

  // 1. Booking request → accepted → handed over → returned → reviewed → business response.
  const r1 = await requests.createRentalRequest(salma, v.rentalRequestSchema.parse({ productId: sono, type: "reservation", quantity: "1", startsAt: localAt(1, 10), endsAt: localAt(2, 10), fulfillment: "pickup", message: "Bonjour, c’est pour un anniversaire (données de démonstration).", idempotencyKey: idem() }));
  await requests.respondToRequest(atlas, r1, "accept", "Parfait, à demain 10 h au dépôt.");
  const [res1] = await db.select({ id: schema.reservations.id }).from(schema.reservations).where(eq(schema.reservations.requestId, r1));
  await reservations.businessReservationAction(atlas, res1!.id, "handover", null);
  await reservations.businessReservationAction(atlas, res1!.id, "return", null);
  await reviews.createReview(salma, res1!.id, 5, "Matériel propre et conforme, équipe ponctuelle. (Avis de démonstration)");
  const [rev] = await db.select({ id: schema.reviews.id }).from(schema.reviews).where(eq(schema.reviews.reservationId, res1!.id));
  await reviews.respondToReview(atlas, rev!.id, "Merci Salma, au plaisir de vous revoir ! (Réponse de démonstration)");

  // 2. Quote request → quote sent (awaiting the customer's answer).
  const r2 = await requests.createRentalRequest(youssef, v.rentalRequestSchema.parse({ productId: tent, type: "quote", quantity: "1", startsAt: localAt(20, 9), endsAt: localAt(22, 18), fulfillment: "delivery", message: "Mariage de 120 personnes à 30 km de Marrakech. Montage inclus ? (démo)", idempotencyKey: idem() }));
  await quotes.sendQuote(
    atlas,
    v.quoteSchema.parse({
      requestId: r2,
      startsAt: localAt(20, 9),
      endsAt: localAt(22, 18),
      items: [{ productId: tent, quantity: "1", amount: "9000" }, { productId: chairs, quantity: "120", amount: "3600" }],
      fees: [{ label: "Livraison, montage et démontage", amount: "1500" }],
      conditions: "Acompte de 30 % à la confirmation, solde à la livraison. (Devis de démonstration)",
      validDays: "7",
    }),
  );

  // 3. Pending booking request awaiting the business (shows in "Requests to handle").
  await requests.createRentalRequest(youssef, v.rentalRequestSchema.parse({ productId: mixer, type: "reservation", quantity: "2", startsAt: localAt(4, 8), endsAt: localAt(5, 18), fulfillment: "either", message: "Pour couler une dalle de 40 m². (démo)", idempotencyKey: idem() }));

  // 4. Direct message thread + a favorite.
  const convo = await messaging.startConversation(salma, chantierId, mixer, "Bonjour, livrez-vous à Mohammedia ? (message de démonstration)");
  await messaging.sendMessage(nadia, convo, "Bonjour, oui, livraison possible à partir de 150 MAD. (message de démonstration)");
  await favorites.toggleFavorite(salma, tent);

  console.log("\nFictional demo data created. Accounts (password shown once):");
  for (const [label, who] of [["customer", salma], ["customer", youssef], ["business owner (approved)", karim], ["business owner (approved)", nadia], ["business owner (pending review)", omar]] as const) {
    console.log(`  ${label.padEnd(32)} ${who.email}`);
  }
  console.log(`  password: ${password}${process.env.SEED_DEMO_PASSWORD ? " (from SEED_DEMO_PASSWORD)" : ""}`);
  console.log("Administrator: none is created. Sign up, confirm the email, then `npm run admin:grant -- <email>`.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Demo seed failed:", err instanceof Error ? `${err.message}${(err as { code?: string }).code ? ` (${(err as { code?: string }).code})` : ""}` : err);
    if ((err as { fieldErrors?: unknown }).fieldErrors) console.error((err as { fieldErrors?: unknown }).fieldErrors);
    process.exit(1);
  });
