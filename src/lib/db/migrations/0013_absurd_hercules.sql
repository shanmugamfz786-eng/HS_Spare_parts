CREATE TABLE "commission_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_id" uuid,
	"rule_name" varchar(150) NOT NULL,
	"rate_basis_points" integer NOT NULL,
	"effective_from" timestamp with time zone DEFAULT now() NOT NULL,
	"effective_to" timestamp with time zone,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cr_rate_valid" CHECK ("commission_rules"."rate_basis_points" >= 0 AND "commission_rules"."rate_basis_points" <= 10000)
);
--> statement-breakpoint
CREATE TABLE "seller_settlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"settlement_number" varchar(50) NOT NULL,
	"vendor_id" uuid NOT NULL,
	"commission_rule_id" uuid,
	"period_start" timestamp with time zone NOT NULL,
	"period_end" timestamp with time zone NOT NULL,
	"gross_sales_minor" integer DEFAULT 0 NOT NULL,
	"commission_minor" integer DEFAULT 0 NOT NULL,
	"deductions_minor" integer DEFAULT 0 NOT NULL,
	"net_payable_minor" integer DEFAULT 0 NOT NULL,
	"status" varchar(32) DEFAULT 'draft' NOT NULL,
	"payment_reference" varchar(150),
	"settled_at" timestamp with time zone,
	"notes" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seller_settlements_settlement_number_unique" UNIQUE("settlement_number"),
	CONSTRAINT "ss_status_valid" CHECK ("seller_settlements"."status" IN ('draft', 'finalized', 'settled', 'cancelled')),
	CONSTRAINT "ss_amounts_valid" CHECK ("seller_settlements"."gross_sales_minor" >= 0 AND "seller_settlements"."commission_minor" >= 0 AND "seller_settlements"."deductions_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "supplier_invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_id" uuid NOT NULL,
	"purchase_order_id" uuid,
	"invoice_number" varchar(100) NOT NULL,
	"currency" varchar(10) DEFAULT 'INR' NOT NULL,
	"total_minor" integer NOT NULL,
	"paid_minor" integer DEFAULT 0 NOT NULL,
	"status" varchar(32) DEFAULT 'pending' NOT NULL,
	"invoice_date" timestamp with time zone DEFAULT now() NOT NULL,
	"due_date" timestamp with time zone,
	"notes" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "si_status_valid" CHECK ("supplier_invoices"."status" IN ('pending', 'approved', 'partially_paid', 'paid', 'disputed', 'cancelled')),
	CONSTRAINT "si_amounts_valid" CHECK ("supplier_invoices"."total_minor" > 0 AND "supplier_invoices"."paid_minor" >= 0 AND "supplier_invoices"."paid_minor" <= "supplier_invoices"."total_minor")
);
--> statement-breakpoint
CREATE TABLE "supplier_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"supplier_invoice_id" uuid NOT NULL,
	"vendor_id" uuid NOT NULL,
	"amount_minor" integer NOT NULL,
	"payment_method" varchar(50) DEFAULT 'bank_transfer_manual' NOT NULL,
	"payment_reference" varchar(150) NOT NULL,
	"paid_at" timestamp with time zone DEFAULT now() NOT NULL,
	"notes" text,
	"recorded_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sp_amount_positive" CHECK ("supplier_payments"."amount_minor" > 0)
);
--> statement-breakpoint
CREATE TABLE "vendor_financial_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workflow_type" varchar(32) NOT NULL,
	"vendor_id" uuid NOT NULL,
	"event_type" varchar(64) NOT NULL,
	"reference_type" varchar(64) NOT NULL,
	"reference_id" varchar(255) NOT NULL,
	"amount_minor" integer NOT NULL,
	"note" text,
	"actor_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vfl_workflow_valid" CHECK ("vendor_financial_ledger"."workflow_type" IN ('supplier_ap', 'marketplace_settlement'))
);
--> statement-breakpoint
ALTER TABLE "commission_rules" ADD CONSTRAINT "commission_rules_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commission_rules" ADD CONSTRAINT "commission_rules_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_settlements" ADD CONSTRAINT "seller_settlements_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_settlements" ADD CONSTRAINT "seller_settlements_commission_rule_id_commission_rules_id_fk" FOREIGN KEY ("commission_rule_id") REFERENCES "public"."commission_rules"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_settlements" ADD CONSTRAINT "seller_settlements_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_invoices" ADD CONSTRAINT "supplier_invoices_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_invoices" ADD CONSTRAINT "supplier_invoices_purchase_order_id_purchase_orders_id_fk" FOREIGN KEY ("purchase_order_id") REFERENCES "public"."purchase_orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_invoices" ADD CONSTRAINT "supplier_invoices_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_supplier_invoice_id_supplier_invoices_id_fk" FOREIGN KEY ("supplier_invoice_id") REFERENCES "public"."supplier_invoices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_financial_ledger" ADD CONSTRAINT "vendor_financial_ledger_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_financial_ledger" ADD CONSTRAINT "vendor_financial_ledger_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cr_vendor_active_idx" ON "commission_rules" USING btree ("vendor_id","is_active");--> statement-breakpoint
CREATE INDEX "ss_vendor_idx" ON "seller_settlements" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "ss_status_idx" ON "seller_settlements" USING btree ("status");--> statement-breakpoint
CREATE INDEX "si_vendor_idx" ON "supplier_invoices" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "si_status_idx" ON "supplier_invoices" USING btree ("status");--> statement-breakpoint
CREATE INDEX "si_po_idx" ON "supplier_invoices" USING btree ("purchase_order_id");--> statement-breakpoint
CREATE INDEX "sp_invoice_idx" ON "supplier_payments" USING btree ("supplier_invoice_id");--> statement-breakpoint
CREATE INDEX "sp_vendor_idx" ON "supplier_payments" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "vfl_vendor_idx" ON "vendor_financial_ledger" USING btree ("vendor_id","created_at");--> statement-breakpoint
CREATE INDEX "vfl_workflow_idx" ON "vendor_financial_ledger" USING btree ("workflow_type");