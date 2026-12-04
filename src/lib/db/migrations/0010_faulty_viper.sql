CREATE TABLE "goods_receipt_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"goods_receipt_id" uuid NOT NULL,
	"purchase_order_item_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"received_quantity" integer NOT NULL,
	"accepted_quantity" integer NOT NULL,
	"rejected_quantity" integer DEFAULT 0 NOT NULL,
	"damaged_quantity" integer DEFAULT 0 NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grn_item_qty_non_negative" CHECK ("goods_receipt_items"."received_quantity" > 0 AND "goods_receipt_items"."accepted_quantity" >= 0 AND "goods_receipt_items"."rejected_quantity" >= 0 AND "goods_receipt_items"."damaged_quantity" >= 0),
	CONSTRAINT "grn_item_qty_sum" CHECK ("goods_receipt_items"."received_quantity" = "goods_receipt_items"."accepted_quantity" + "goods_receipt_items"."rejected_quantity" + "goods_receipt_items"."damaged_quantity")
);
--> statement-breakpoint
CREATE TABLE "goods_receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"grn_number" varchar(50) NOT NULL,
	"purchase_order_id" uuid NOT NULL,
	"vendor_id" uuid NOT NULL,
	"idempotency_key" varchar(128) NOT NULL,
	"status" varchar(32) DEFAULT 'accepted' NOT NULL,
	"notes" text,
	"received_by" uuid,
	"accepted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "goods_receipts_grn_number_unique" UNIQUE("grn_number"),
	CONSTRAINT "goods_receipts_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "grn_status_valid" CHECK ("goods_receipts"."status" IN ('accepted', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "inventory_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_id" uuid,
	"vendor_id" uuid,
	"vendor_product_id" uuid,
	"ownership_model" varchar(32) DEFAULT 'hs_owned' NOT NULL,
	"reason_code" varchar(64) NOT NULL,
	"quantity_delta" integer NOT NULL,
	"source_type" varchar(32) NOT NULL,
	"source_id" varchar(255) NOT NULL,
	"note" text,
	"actor_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inv_mov_ownership_valid" CHECK ("inventory_movements"."ownership_model" IN ('hs_owned', 'vendor_owned')),
	CONSTRAINT "inv_mov_reason_valid" CHECK ("inventory_movements"."reason_code" IN ('grn_receipt', 'manual_adjustment', 'damaged_writeoff', 'order_commit', 'order_release', 'reconciliation_fix')),
	CONSTRAINT "inv_mov_source_valid" CHECK ("inventory_movements"."source_type" IN ('grn', 'order', 'adjustment', 'reconciliation'))
);
--> statement-breakpoint
ALTER TABLE "goods_receipt_items" ADD CONSTRAINT "goods_receipt_items_goods_receipt_id_goods_receipts_id_fk" FOREIGN KEY ("goods_receipt_id") REFERENCES "public"."goods_receipts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goods_receipt_items" ADD CONSTRAINT "goods_receipt_items_purchase_order_item_id_purchase_order_items_id_fk" FOREIGN KEY ("purchase_order_item_id") REFERENCES "public"."purchase_order_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goods_receipt_items" ADD CONSTRAINT "goods_receipt_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goods_receipts" ADD CONSTRAINT "goods_receipts_purchase_order_id_purchase_orders_id_fk" FOREIGN KEY ("purchase_order_id") REFERENCES "public"."purchase_orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goods_receipts" ADD CONSTRAINT "goods_receipts_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goods_receipts" ADD CONSTRAINT "goods_receipts_received_by_users_id_fk" FOREIGN KEY ("received_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_vendor_product_id_vendor_products_id_fk" FOREIGN KEY ("vendor_product_id") REFERENCES "public"."vendor_products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "grn_item_grn_idx" ON "goods_receipt_items" USING btree ("goods_receipt_id");--> statement-breakpoint
CREATE INDEX "grn_item_poi_idx" ON "goods_receipt_items" USING btree ("purchase_order_item_id");--> statement-breakpoint
CREATE INDEX "grn_po_idx" ON "goods_receipts" USING btree ("purchase_order_id");--> statement-breakpoint
CREATE INDEX "grn_vendor_idx" ON "goods_receipts" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "grn_number_idx" ON "goods_receipts" USING btree ("grn_number");--> statement-breakpoint
CREATE INDEX "inv_mov_prod_idx" ON "inventory_movements" USING btree ("product_id","created_at");--> statement-breakpoint
CREATE INDEX "inv_mov_vendor_idx" ON "inventory_movements" USING btree ("vendor_id","created_at");--> statement-breakpoint
CREATE INDEX "inv_mov_ownership_idx" ON "inventory_movements" USING btree ("ownership_model");--> statement-breakpoint
CREATE INDEX "inv_mov_source_idx" ON "inventory_movements" USING btree ("source_type","source_id");