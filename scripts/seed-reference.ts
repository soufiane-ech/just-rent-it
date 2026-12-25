/**
 * Reference data: Moroccan cities, the category tree, category attributes and the default
 * (free, launch) subscription plan. This is REAL reference data, safe for production.
 *
 * Idempotent: rows are inserted with ON CONFLICT DO NOTHING, so re-running never overwrites
 * changes made later by administrators in /admin.
 *
 * Usage: npm run db:seed:reference            (DATABASE_URL)
 *        npm run db:seed:reference -- --test  (TEST_DATABASE_URL)
 */
import { config } from "dotenv";
import postgres from "postgres";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

type City = [slug: string, fr: string, ar: string, en: string, region: string];
const CITIES: City[] = [
  ["casablanca", "Casablanca", "الدار البيضاء", "Casablanca", "Casablanca-Settat"],
  ["rabat", "Rabat", "الرباط", "Rabat", "Rabat-Salé-Kénitra"],
  ["marrakech", "Marrakech", "مراكش", "Marrakesh", "Marrakech-Safi"],
  ["tanger", "Tanger", "طنجة", "Tangier", "Tanger-Tétouan-Al Hoceïma"],
  ["fes", "Fès", "فاس", "Fez", "Fès-Meknès"],
  ["agadir", "Agadir", "أكادير", "Agadir", "Souss-Massa"],
  ["meknes", "Meknès", "مكناس", "Meknes", "Fès-Meknès"],
  ["oujda", "Oujda", "وجدة", "Oujda", "Oriental"],
  ["kenitra", "Kénitra", "القنيطرة", "Kenitra", "Rabat-Salé-Kénitra"],
  ["tetouan", "Tétouan", "تطوان", "Tetouan", "Tanger-Tétouan-Al Hoceïma"],
  ["sale", "Salé", "سلا", "Salé", "Rabat-Salé-Kénitra"],
  ["temara", "Témara", "تمارة", "Temara", "Rabat-Salé-Kénitra"],
  ["mohammedia", "Mohammedia", "المحمدية", "Mohammedia", "Casablanca-Settat"],
  ["el-jadida", "El Jadida", "الجديدة", "El Jadida", "Casablanca-Settat"],
  ["berrechid", "Berrechid", "برشيد", "Berrechid", "Casablanca-Settat"],
  ["settat", "Settat", "سطات", "Settat", "Casablanca-Settat"],
  ["safi", "Safi", "آسفي", "Safi", "Marrakech-Safi"],
  ["essaouira", "Essaouira", "الصويرة", "Essaouira", "Marrakech-Safi"],
  ["beni-mellal", "Béni Mellal", "بني ملال", "Beni Mellal", "Béni Mellal-Khénifra"],
  ["khouribga", "Khouribga", "خريبكة", "Khouribga", "Béni Mellal-Khénifra"],
  ["nador", "Nador", "الناظور", "Nador", "Oriental"],
  ["al-hoceima", "Al Hoceïma", "الحسيمة", "Al Hoceima", "Tanger-Tétouan-Al Hoceïma"],
  ["larache", "Larache", "العرائش", "Larache", "Tanger-Tétouan-Al Hoceïma"],
  ["taza", "Taza", "تازة", "Taza", "Fès-Meknès"],
  ["ifrane", "Ifrane", "إفران", "Ifrane", "Fès-Meknès"],
  ["ouarzazate", "Ouarzazate", "ورزازات", "Ouarzazate", "Drâa-Tafilalet"],
  ["errachidia", "Errachidia", "الرشيدية", "Errachidia", "Drâa-Tafilalet"],
  ["guelmim", "Guelmim", "كلميم", "Guelmim", "Guelmim-Oued Noun"],
  ["laayoune", "Laâyoune", "العيون", "Laayoune", "Laâyoune-Sakia El Hamra"],
  ["dakhla", "Dakhla", "الداخلة", "Dakhla", "Dakhla-Oued Ed-Dahab"],
];

type Opt = [value: string, fr: string, ar: string, en: string];
type Attr = {
  key: string;
  label: [fr: string, ar: string, en: string];
  type: "text" | "number" | "boolean" | "select";
  unit?: string;
  options?: Opt[];
  filterable?: boolean;
  required?: boolean;
};
type Cat = {
  slug: string;
  name: [fr: string, ar: string, en: string];
  description?: [fr: string, ar: string, en: string];
  icon: string;
  attributes?: Attr[];
  children?: Omit<Cat, "children">[];
};

const POWER: Attr = {
  key: "power_source",
  label: ["Alimentation", "مصدر الطاقة", "Power source"],
  type: "select",
  filterable: true,
  options: [
    ["electric", "Électrique (secteur)", "كهربائي", "Electric (mains)"],
    ["battery", "Batterie", "بطارية", "Battery"],
    ["petrol", "Essence", "بنزين", "Petrol"],
    ["diesel", "Diesel", "ديزل", "Diesel"],
  ],
};

const CATEGORIES: Cat[] = [
  {
    slug: "btp-chantier",
    name: ["BTP & chantier", "البناء والأوراش", "Construction"],
    description: [
      "Bétonnières, échafaudages, compacteurs, groupes électrogènes et engins pour vos chantiers.",
      "خلاطات الإسمنت، السقالات، آلات الدك، المولدات الكهربائية والآليات لأوراشكم.",
      "Concrete mixers, scaffolding, compactors, generators and machinery for your sites.",
    ],
    icon: "hardhat",
    attributes: [POWER, { key: "weight", label: ["Poids", "الوزن", "Weight"], type: "number", unit: "kg" }],
    children: [
      { slug: "betonnieres", name: ["Bétonnières", "خلاطات الإسمنت", "Concrete mixers"], icon: "hardhat", attributes: [{ key: "capacity_l", label: ["Capacité", "السعة", "Capacity"], type: "number", unit: "L", filterable: true }] },
      { slug: "echafaudages", name: ["Échafaudages", "السقالات", "Scaffolding"], icon: "hardhat", attributes: [{ key: "working_height", label: ["Hauteur de travail", "ارتفاع العمل", "Working height"], type: "number", unit: "m", filterable: true }] },
      { slug: "compacteurs", name: ["Compacteurs & plaques vibrantes", "آلات الدك والصفائح الهزازة", "Compactors & plate compactors"], icon: "hardhat" },
      { slug: "groupes-electrogenes", name: ["Groupes électrogènes", "المولدات الكهربائية", "Generators"], icon: "hardhat", attributes: [{ key: "power_kva", label: ["Puissance", "القدرة", "Power"], type: "number", unit: "kVA", filterable: true }] },
      {
        slug: "engins",
        name: ["Mini-pelles & engins", "الحفارات الصغيرة والآليات", "Mini excavators & machinery"],
        icon: "tractor",
        attributes: [
          { key: "operating_weight", label: ["Poids opérationnel", "الوزن التشغيلي", "Operating weight"], type: "number", unit: "t", filterable: true },
          { key: "with_operator", label: ["Avec conducteur", "مع سائق", "With operator"], type: "boolean", filterable: true },
        ],
      },
    ],
  },
  {
    slug: "outillage",
    name: ["Outillage", "الأدوات", "Tools"],
    description: [
      "Perceuses, perforateurs, scies, ponceuses, nettoyeurs haute pression et échelles.",
      "المثاقب، آلات الثقب، المناشير، آلات الصنفرة، آلات التنظيف بالضغط العالي والسلالم.",
      "Drills, hammer drills, saws, sanders, pressure washers and ladders.",
    ],
    icon: "drill",
    attributes: [POWER],
    children: [
      { slug: "electroportatif", name: ["Outillage électroportatif", "الأدوات الكهربائية المحمولة", "Power tools"], icon: "drill" },
      { slug: "nettoyage", name: ["Nettoyage", "التنظيف", "Cleaning equipment"], icon: "wrench" },
      { slug: "echelles", name: ["Échelles & escabeaux", "السلالم", "Ladders"], icon: "wrench", attributes: [{ key: "max_height", label: ["Hauteur max.", "أقصى ارتفاع", "Max. height"], type: "number", unit: "m", filterable: true }] },
      { slug: "soudure", name: ["Soudure", "اللحام", "Welding"], icon: "wrench" },
    ],
  },
  {
    slug: "evenementiel",
    name: ["Événementiel & réception", "الحفلات والمناسبات", "Events & parties"],
    description: [
      "Tentes, chapiteaux, mobilier, vaisselle et décoration pour mariages, fêtes et événements professionnels.",
      "الخيام، الأثاث، الأواني والديكور للأعراس والحفلات والمناسبات المهنية.",
      "Tents, marquees, furniture, tableware and decoration for weddings, parties and corporate events.",
    ],
    icon: "party",
    children: [
      {
        slug: "tentes-chapiteaux",
        name: ["Tentes & chapiteaux", "الخيام", "Tents & marquees"],
        icon: "tent",
        attributes: [
          { key: "capacity_people", label: ["Capacité (personnes)", "السعة (أشخاص)", "Capacity (people)"], type: "number", filterable: true },
          { key: "surface_m2", label: ["Surface", "المساحة", "Area"], type: "number", unit: "m²" },
        ],
      },
      { slug: "mobilier-evenementiel", name: ["Mobilier événementiel", "أثاث المناسبات", "Event furniture"], icon: "sofa" },
      { slug: "materiel-traiteur", name: ["Matériel de traiteur", "معدات الممون", "Catering equipment"], icon: "package" },
      { slug: "decoration", name: ["Décoration", "الديكور", "Decoration"], icon: "party" },
    ],
  },
  {
    slug: "son-lumiere-video",
    name: ["Son, lumière & vidéo", "الصوت والإضاءة والفيديو", "Sound, lighting & video"],
    description: [
      "Sonorisation, éclairage scénique, vidéoprojecteurs, écrans et matériel photo/vidéo.",
      "أنظمة الصوت، إضاءة المنصات، أجهزة العرض، الشاشات ومعدات التصوير.",
      "PA systems, stage lighting, projectors, screens and photo/video equipment.",
    ],
    icon: "speaker",
    attributes: [{ key: "with_technician", label: ["Avec technicien", "مع تقني", "With technician"], type: "boolean", filterable: true }],
    children: [
      { slug: "sonorisation", name: ["Sonorisation", "أنظمة الصوت", "PA systems"], icon: "speaker", attributes: [{ key: "power_w", label: ["Puissance", "القدرة", "Power"], type: "number", unit: "W", filterable: true }] },
      { slug: "eclairage", name: ["Éclairage scénique", "إضاءة المنصات", "Stage lighting"], icon: "music" },
      { slug: "videoprojecteurs-ecrans", name: ["Vidéoprojecteurs & écrans", "أجهزة العرض والشاشات", "Projectors & screens"], icon: "tv", attributes: [{ key: "brightness_lm", label: ["Luminosité", "السطوع", "Brightness"], type: "number", unit: "lm" }] },
      { slug: "photo-video", name: ["Photo & vidéo", "التصوير الفوتوغرافي والفيديو", "Photo & video"], icon: "camera" },
    ],
  },
  {
    slug: "transport-manutention",
    name: ["Transport & manutention", "النقل والمناولة", "Transport & handling"],
    description: [
      "Utilitaires, remorques, chariots élévateurs et transpalettes.",
      "المركبات النفعية، المقطورات، الرافعات الشوكية وعربات المنصات.",
      "Vans, trailers, forklifts and pallet trucks.",
    ],
    icon: "truck",
    children: [
      {
        slug: "utilitaires",
        name: ["Utilitaires", "المركبات النفعية", "Vans"],
        icon: "truck",
        attributes: [
          { key: "volume_m3", label: ["Volume utile", "الحجم النافع", "Load volume"], type: "number", unit: "m³", filterable: true },
          { key: "with_driver", label: ["Avec chauffeur", "مع سائق", "With driver"], type: "boolean", filterable: true },
          {
            key: "license",
            label: ["Permis requis", "رخصة السياقة المطلوبة", "Licence required"],
            type: "select",
            filterable: true,
            options: [
              ["b", "Permis B", "رخصة B", "B licence"],
              ["c", "Permis C", "رخصة C", "C licence"],
            ],
          },
        ],
      },
      { slug: "remorques", name: ["Remorques", "المقطورات", "Trailers"], icon: "truck", attributes: [{ key: "payload_kg", label: ["Charge utile", "الحمولة", "Payload"], type: "number", unit: "kg", filterable: true }] },
      { slug: "manutention", name: ["Chariots & manutention", "الرافعات والمناولة", "Forklifts & handling"], icon: "package", attributes: [{ key: "lift_capacity_kg", label: ["Capacité de levage", "قدرة الرفع", "Lift capacity"], type: "number", unit: "kg", filterable: true }] },
    ],
  },
  {
    slug: "jardin",
    name: ["Jardin & espaces verts", "الحدائق والمساحات الخضراء", "Garden & landscaping"],
    description: [
      "Tondeuses, débroussailleuses, taille-haies, motoculteurs et broyeurs.",
      "آلات جز العشب، آلات تقليم الشجيرات، آلات الحرث الصغيرة والمطاحن.",
      "Lawn mowers, brush cutters, hedge trimmers, tillers and shredders.",
    ],
    icon: "tractor",
    attributes: [POWER],
    children: [
      { slug: "tondeuses", name: ["Tondeuses", "آلات جز العشب", "Lawn mowers"], icon: "tractor" },
      { slug: "debroussailleuses", name: ["Débroussailleuses & taille-haies", "آلات قص الأعشاب والتقليم", "Brush cutters & hedge trimmers"], icon: "tractor" },
      { slug: "motoculteurs", name: ["Motoculteurs", "آلات الحرث الصغيرة", "Tillers"], icon: "tractor" },
    ],
  },
  {
    slug: "loisirs",
    name: ["Loisirs & plein air", "الترفيه والهواء الطلق", "Leisure & outdoor"],
    description: [
      "Vélos, matériel de camping et équipements de loisirs.",
      "الدراجات، معدات التخييم وتجهيزات الترفيه.",
      "Bikes, camping gear and leisure equipment.",
    ],
    icon: "bike",
    children: [
      {
        slug: "velos",
        name: ["Vélos", "الدراجات", "Bikes"],
        icon: "bike",
        attributes: [
          {
            key: "bike_type",
            label: ["Type de vélo", "نوع الدراجة", "Bike type"],
            type: "select",
            filterable: true,
            options: [
              ["city", "Ville", "حضرية", "City"],
              ["mountain", "VTT", "جبلية", "Mountain"],
              ["electric", "Électrique", "كهربائية", "Electric"],
            ],
          },
        ],
      },
      { slug: "camping", name: ["Camping", "التخييم", "Camping"], icon: "tent" },
    ],
  },
];

export async function seedReference(url: string) {
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  const counts = { cities: 0, categories: 0, attributes: 0, plans: 0 };
  try {
    await sql.begin(async (tx) => {
      for (const [i, [slug, fr, ar, en, region]] of CITIES.entries()) {
        const r = await tx`
          INSERT INTO cities (slug, name_fr, name_ar, name_en, region, sort_order)
          VALUES (${slug}, ${fr}, ${ar}, ${en}, ${region}, ${i * 10})
          ON CONFLICT (slug) DO NOTHING`;
        counts.cities += r.count;
      }

      const insertCategory = async (c: Omit<Cat, "children">, parentId: string | null, order: number) => {
        const r = await tx`
          INSERT INTO categories (parent_id, slug, name_fr, name_ar, name_en, description_fr, description_ar, description_en, icon, sort_order)
          VALUES (${parentId}, ${c.slug}, ${c.name[0]}, ${c.name[1]}, ${c.name[2]},
                  ${c.description?.[0] ?? null}, ${c.description?.[1] ?? null}, ${c.description?.[2] ?? null}, ${c.icon}, ${order})
          ON CONFLICT (slug) DO NOTHING`;
        counts.categories += r.count;
        const [row] = await tx<{ id: string }[]>`SELECT id FROM categories WHERE slug = ${c.slug}`;
        for (const [j, a] of (c.attributes ?? []).entries()) {
          const options = (a.options ?? []).map(([value, labelFr, labelAr, labelEn]) => ({ value, labelFr, labelAr, labelEn }));
          const ra = await tx`
            INSERT INTO category_attributes (category_id, key, label_fr, label_ar, label_en, type, options, unit, is_required, is_filterable, sort_order)
            VALUES (${row!.id}, ${a.key}, ${a.label[0]}, ${a.label[1]}, ${a.label[2]}, ${a.type}, ${tx.json(options)},
                    ${a.unit ?? null}, ${a.required ?? false}, ${a.filterable ?? false}, ${j * 10})
            ON CONFLICT (category_id, key) DO NOTHING`;
          counts.attributes += ra.count;
        }
        return row!.id;
      };

      for (const [i, root] of CATEGORIES.entries()) {
        const rootId = await insertCategory(root, null, i * 10);
        for (const [j, child] of (root.children ?? []).entries()) await insertCategory(child, rootId, j * 10);
      }

      // Default plan: free during launch. Commercial plans are configured later in /admin and stay
      // inactive while FEATURE_MONETIZATION=false.
      const rp = await tx`
        INSERT INTO subscription_plans (code, name_fr, name_ar, name_en, price_cents, billing_interval, trial_days, features, is_default, is_active, sort_order)
        VALUES ('launch', 'Lancement (gratuit)', 'الإطلاق (مجاني)', 'Launch (free)', NULL, NULL, 0, ${tx.json({})}, true, true, 0)
        ON CONFLICT DO NOTHING`;
      counts.plans += rp.count;
    });
  } finally {
    await sql.end();
  }
  return counts;
}

const isDirectRun = process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/seed-reference.ts");
if (isDirectRun) {
  const useTest = process.argv.includes("--test");
  const url = useTest ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
  if (!url) {
    console.error(`${useTest ? "TEST_DATABASE_URL" : "DATABASE_URL"} is not set`);
    process.exit(1);
  }
  seedReference(url)
    .then((c) => console.log(`Reference data: +${c.cities} cities, +${c.categories} categories, +${c.attributes} attributes, +${c.plans} plans (existing rows untouched).`))
    .catch((err) => {
      console.error("Seeding failed:", err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
