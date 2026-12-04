CREATE TABLE "order_item_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"order_item_id" uuid NOT NULL,
	"ownership_model" varchar(32) DEFAULT 'hs_owned' NOT NULL,
	"vendor_id" uuid,
	"seller_order_id" uuid,
	"seller_listing_id" uuid,
	"allocated_quantity" integer NOT NULL,
	"fulfilled_quantity" integer DEFAULT 0 NOT NULL,
	"line_total_minor" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "oia_ownership_valid" CHECK ("order_item_allocations"."ownership_model" IN ('hs_owned', 'vendor_owned')),
	CONSTRAINT "oia_qty_positive" CHECK ("order_item_allocations"."allocated_quantity" > 0),
	CONSTRAINT "oia_fulfilled_valid" CHECK ("order_item_allocations"."fulfilled_quantity" >= 0 AND "order_item_allocations"."fulfilled_quantity" <= "order_item_allocations"."allocated_quantity")
);
--> statement-breakpoint
CREATE TABLE "seller_order_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seller_order_id" uuid NOT NULL,
	"actor_user_id" uuid,
	"actor_type" varchar(32) DEFAULT 'vendor_user' NOT NULL,
	"old_status" varchar(32),
	"new_status" varchar(32) NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "soe_actor_type_valid" CHECK ("seller_order_events"."actor_type" IN ('admin', 'vendor_user', 'system'))
);
--> statement-breakpoint
CREATE TABLE "seller_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seller_order_number" varchar(50) NOT NULL,
	"order_id" uuid NOT NULL,
	"vendor_id" uuid NOT NULL,
	"fulfillment_status" varchar(32) DEFAULT 'pending' NOT NULL,
	"subtotal_minor" integer DEFAULT 0 NOT NULL,
	"carrier" varchar(100),
	"tracking_number" varchar(100),
	"tracking_url" text,
	"notes" text,
	"shipped_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seller_orders_seller_order_number_unique" UNIQUE("seller_order_number"),
	CONSTRAINT "so_status_valid" CHECK ("seller_orders"."fulfillment_status" IN ('pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled')),
	CONSTRAINT "so_subtotal_non_negative" CHECK ("seller_orders"."subtotal_minor" >= 0)
);
--> statement-breakpoint
ALTER TABLE "order_item_allocations" ADD CONSTRAINT "order_item_allocations_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item_allocations" ADD CONSTRAINT "order_item_allocations_order_item_id_order_items_id_fk" FOREIGN KEY ("order_item_id") REFERENCES "public"."order_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item_allocations" ADD CONSTRAINT "order_item_allocations_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item_allocations" ADD CONSTRAINT "order_item_allocations_seller_order_id_seller_orders_id_fk" FOREIGN KEY ("seller_order_id") REFERENCES "public"."seller_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item_allocations" ADD CONSTRAINT "order_item_allocations_seller_listing_id_seller_listings_id_fk" FOREIGN KEY ("seller_listing_id") REFERENCES "public"."seller_listings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_order_events" ADD CONSTRAINT "seller_order_events_seller_order_id_seller_orders_id_fk" FOREIGN KEY ("seller_order_id") REFERENCES "public"."seller_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_order_events" ADD CONSTRAINT "seller_order_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_orders" ADD CONSTRAINT "seller_orders_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_orders" ADD CONSTRAINT "seller_orders_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "oia_order_idx" ON "order_item_allocations" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "oia_item_idx" ON "order_item_allocations" USING btree ("order_item_id");--> statement-breakpoint
CREATE INDEX "oia_seller_order_idx" ON "order_item_allocations" USING btree ("seller_order_id");--> statement-breakpoint
CREATE INDEX "oia_vendor_idx" ON "order_item_allocations" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "soe_seller_order_idx" ON "seller_order_events" USING btree ("seller_order_id");--> statement-breakpoint
CREATE INDEX "soe_created_idx" ON "seller_order_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "so_order_idx" ON "seller_orders" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "so_vendor_idx" ON "seller_orders" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "so_status_idx" ON "seller_orders" USING btree ("fulfillment_status");