/**
 * Points every test at the dedicated TEST database (never the dev or production database).
 */
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}
if (process.env.TEST_DATABASE_MIGRATION_URL) {
  process.env.DATABASE_MIGRATION_URL = process.env.TEST_DATABASE_MIGRATION_URL;
}
process.env.STORAGE_LOCAL_DIR = "./.local/test-storage";
process.env.JRI_TEST = "true";
