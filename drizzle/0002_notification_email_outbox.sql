ALTER TABLE "notifications" ADD COLUMN "email_template" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "email_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "notifications_email_outbox_idx" ON "notifications" USING btree ("created_at") WHERE "notifications"."email_template" IS NOT NULL AND "notifications"."emailed_at" IS NULL;