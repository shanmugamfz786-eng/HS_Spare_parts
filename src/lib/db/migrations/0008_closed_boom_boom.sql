CREATE TABLE "vendor_product_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_id" uuid NOT NULL,
	"vendor_product_id" uuid,
	"target_product_id" uuid,
	"request_type" varchar(32) NOT NULL,
	"proposed_payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" varchar(32) DEFAULT 'pending_review' NOT NULL,
	"submitted_by" uuid,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"review_notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vpr_request_type_valid" CHECK ("vendor_product_requests"."request_type" IN ('associate_existing', 'new_catalogue_product', 'update_details')),
	CONSTRAINT "vpr_status_valid" CHECK ("vendor_product_requests"."status" IN ('pending_review', 'approved', 'rejected'))
);
--> statement-breakpoint
CREATE TABLE "vendor_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"ownership_model" varchar(32) DEFAULT 'hs_owned' NOT NULL,
	"condition" varchar(32) DEFAULT 'new' NOT NULL,
	"condition_grade" varchar(16),
	"condition_notes" text,
	"vendor_product_code" varchar(100),
	"vendor_sku" varchar(100),
	"manufacturer_part_number" varchar(100),
	"vendor_price_minor" integer,
	"vendor_stock_quantity" integer DEFAULT 0 NOT NULL,
	"notes" text,
	"approval_status" varchar(32) DEFAULT 'pending_review' NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"created_by" uuid,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"review_notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vp_ownership_valid" CHECK ("vendor_products"."ownership_model" IN ('hs_owned', 'vendor_owned')),
	CONSTRAINT "vp_condition_valid" CHECK ("vendor_products"."condition" IN ('new', 'used')),
	CONSTRAINT "vp_approval_status_valid" CHECK ("vendor_products"."approval_status" IN ('pending_review', 'approved', 'rejected')),
	CONSTRAINT "vp_price_non_negative" CHECK ("vendor_products"."vendor_price_minor" IS NULL OR "vendor_products"."vendor_price_minor" >= 0),
	CONSTRAINT "vp_stock_non_negative" CHECK ("vendor_products"."vendor_stock_quantity" >= 0)
);
--> statement-breakpoint
ALTER TABLE "vendor_product_requests" ADD CONSTRAINT "vendor_product_requests_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_product_requests" ADD CONSTRAINT "vendor_product_requests_vendor_product_id_vendor_products_id_fk" FOREIGN KEY ("vendor_product_id") REFERENCES "public"."vendor_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_product_requests" ADD CONSTRAINT "vendor_product_requests_target_product_id_products_id_fk" FOREIGN KEY ("target_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_product_requests" ADD CONSTRAINT "vendor_product_requests_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_product_requests" ADD CONSTRAINT "vendor_product_requests_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_products" ADD CONSTRAINT "vendor_products_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_products" ADD CONSTRAINT "vendor_products_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_products" ADD CONSTRAINT "vendor_products_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_products" ADD CONSTRAINT "vendor_products_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "vpr_vendor_idx" ON "vendor_product_requests" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "vpr_status_idx" ON "vendor_product_requests" USING btree ("status");--> statement-breakpoint
CREATE INDEX "vpr_type_idx" ON "vendor_product_requests" USING btree ("request_type");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_vendor_product_mapping" ON "vendor_products" USING btree ("vendor_id","product_id","condition","ownership_model");--> statement-breakpoint
CREATE INDEX "vp_vendor_idx" ON "vendor_products" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "vp_product_idx" ON "vendor_products" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "vp_approval_idx" ON "vendor_products" USING btree ("approval_status","is_active");