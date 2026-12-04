CREATE TABLE "vendor_addresses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_id" uuid NOT NULL,
	"address_type" varchar(32) DEFAULT 'registered' NOT NULL,
	"contact_name" varchar(255),
	"phone" varchar(50),
	"address_line1" text NOT NULL,
	"address_line2" text,
	"city" varchar(100) NOT NULL,
	"state_region" varchar(100) NOT NULL,
	"postal_code" varchar(20) NOT NULL,
	"country_code" varchar(10) DEFAULT 'IN' NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vendor_addresses_type_valid" CHECK ("vendor_addresses"."address_type" IN ('registered', 'warehouse', 'billing', 'pickup'))
);
--> statement-breakpoint
CREATE TABLE "vendor_audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_id" uuid,
	"actor_user_id" uuid,
	"actor_type" varchar(32) DEFAULT 'vendor_user' NOT NULL,
	"action" varchar(100) NOT NULL,
	"entity_type" varchar(100) NOT NULL,
	"entity_id" varchar(255) NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"request_id" varchar(100),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vendor_audit_actor_type_valid" CHECK ("vendor_audit_logs"."actor_type" IN ('admin', 'vendor_user', 'system'))
);
--> statement-breakpoint
CREATE TABLE "vendor_capabilities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_id" uuid NOT NULL,
	"capability" varchar(50) NOT NULL,
	"status" varchar(32) DEFAULT 'pending' NOT NULL,
	"granted_at" timestamp with time zone,
	"granted_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vendor_capabilities_type_valid" CHECK ("vendor_capabilities"."capability" IN ('supplier', 'marketplace_seller')),
	CONSTRAINT "vendor_capabilities_status_valid" CHECK ("vendor_capabilities"."status" IN ('pending', 'active', 'inactive'))
);
--> statement-breakpoint
CREATE TABLE "vendor_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" varchar(32) DEFAULT 'staff' NOT NULL,
	"status" varchar(32) DEFAULT 'active' NOT NULL,
	"invited_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vendor_users_role_valid" CHECK ("vendor_users"."role" IN ('owner', 'manager', 'staff')),
	CONSTRAINT "vendor_users_status_valid" CHECK ("vendor_users"."status" IN ('invited', 'active', 'suspended', 'removed'))
);
--> statement-breakpoint
CREATE TABLE "vendors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_code" varchar(50),
	"business_name" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"contact_person" varchar(255),
	"business_email" varchar(255) NOT NULL,
	"business_phone" varchar(50),
	"tax_identifier" varchar(100),
	"status" varchar(32) DEFAULT 'pending_review' NOT NULL,
	"admin_notes" text,
	"rejection_reason" text,
	"approved_at" timestamp with time zone,
	"approved_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vendors_vendor_code_unique" UNIQUE("vendor_code"),
	CONSTRAINT "vendors_slug_unique" UNIQUE("slug"),
	CONSTRAINT "vendors_status_valid" CHECK ("vendors"."status" IN ('pending_review', 'active', 'suspended', 'rejected', 'inactive'))
);
--> statement-breakpoint
ALTER TABLE "vendor_addresses" ADD CONSTRAINT "vendor_addresses_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_audit_logs" ADD CONSTRAINT "vendor_audit_logs_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_audit_logs" ADD CONSTRAINT "vendor_audit_logs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_capabilities" ADD CONSTRAINT "vendor_capabilities_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_capabilities" ADD CONSTRAINT "vendor_capabilities_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_users" ADD CONSTRAINT "vendor_users_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_users" ADD CONSTRAINT "vendor_users_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_users" ADD CONSTRAINT "vendor_users_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "vendor_addr_vendor_idx" ON "vendor_addresses" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "vendor_addr_type_idx" ON "vendor_addresses" USING btree ("vendor_id","address_type");--> statement-breakpoint
CREATE INDEX "vendor_addr_postal_idx" ON "vendor_addresses" USING btree ("postal_code");--> statement-breakpoint
CREATE INDEX "vendor_audit_vendor_created_idx" ON "vendor_audit_logs" USING btree ("vendor_id","created_at");--> statement-breakpoint
CREATE INDEX "vendor_audit_actor_created_idx" ON "vendor_audit_logs" USING btree ("actor_user_id","created_at");--> statement-breakpoint
CREATE INDEX "vendor_audit_entity_idx" ON "vendor_audit_logs" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_vendor_capability" ON "vendor_capabilities" USING btree ("vendor_id","capability");--> statement-breakpoint
CREATE INDEX "vendor_cap_vendor_idx" ON "vendor_capabilities" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "vendor_cap_status_idx" ON "vendor_capabilities" USING btree ("capability","status");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_vendor_user_membership" ON "vendor_users" USING btree ("vendor_id","user_id");--> statement-breakpoint
CREATE INDEX "vendor_users_vendor_idx" ON "vendor_users" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "vendor_users_user_idx" ON "vendor_users" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "vendor_users_status_idx" ON "vendor_users" USING btree ("status");--> statement-breakpoint
CREATE INDEX "vendor_slug_idx" ON "vendors" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "vendor_code_idx" ON "vendors" USING btree ("vendor_code");--> statement-breakpoint
CREATE INDEX "vendor_status_idx" ON "vendors" USING btree ("status");--> statement-breakpoint
CREATE INDEX "vendor_email_idx" ON "vendors" USING btree ("business_email");