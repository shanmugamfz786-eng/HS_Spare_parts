CREATE TABLE "seller_listings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"vendor_product_id" uuid,
	"seller_sku" varchar(100),
	"condition" varchar(32) DEFAULT 'new' NOT NULL,
	"condition_grade" varchar(16),
	"condition_notes" text,
	"listing_price_minor" integer NOT NULL,
	"available_quantity" integer DEFAULT 0 NOT NULL,
	"moderation_status" varchar(32) DEFAULT 'pending_review' NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"review_notes" text,
	"submitted_by" uuid,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sl_condition_valid" CHECK ("seller_listings"."condition" IN ('new', 'used')),
	CONSTRAINT "sl_moderation_status_valid" CHECK ("seller_listings"."moderation_status" IN ('pending_review', 'approved', 'rejected')),
	CONSTRAINT "sl_price_positive" CHECK ("seller_listings"."listing_price_minor" > 0),
	CONSTRAINT "sl_qty_non_negative" CHECK ("seller_listings"."available_quantity" >= 0)
);
--> statement-breakpoint
ALTER TABLE "seller_listings" ADD CONSTRAINT "seller_listings_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_listings" ADD CONSTRAINT "seller_listings_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_listings" ADD CONSTRAINT "seller_listings_vendor_product_id_vendor_products_id_fk" FOREIGN KEY ("vendor_product_id") REFERENCES "public"."vendor_products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_listings" ADD CONSTRAINT "seller_listings_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_listings" ADD CONSTRAINT "seller_listings_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_seller_listing_prod_cond" ON "seller_listings" USING btree ("vendor_id","product_id","condition");--> statement-breakpoint
CREATE INDEX "sl_vendor_idx" ON "seller_listings" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "sl_product_idx" ON "seller_listings" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "sl_storefront_idx" ON "seller_listings" USING btree ("product_id","moderation_status","is_active");