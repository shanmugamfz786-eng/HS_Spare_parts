CREATE TABLE "vendor_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor_id" uuid NOT NULL,
	"document_type" varchar(64) NOT NULL,
	"document_label" varchar(255) NOT NULL,
	"document_number_masked" varchar(100),
	"storage_key" varchar(255) NOT NULL,
	"mime_type" varchar(100),
	"file_size_bytes" integer,
	"verification_status" varchar(32) DEFAULT 'pending' NOT NULL,
	"review_notes" text,
	"uploaded_by" uuid,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vendor_documents_type_valid" CHECK ("vendor_documents"."document_type" IN ('gst_certificate', 'pan_card', 'business_registration', 'trade_license', 'cancelled_cheque', 'other')),
	CONSTRAINT "vendor_documents_status_valid" CHECK ("vendor_documents"."verification_status" IN ('pending', 'verified', 'rejected'))
);
--> statement-breakpoint
ALTER TABLE "vendor_documents" ADD CONSTRAINT "vendor_documents_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_documents" ADD CONSTRAINT "vendor_documents_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_documents" ADD CONSTRAINT "vendor_documents_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "vendor_doc_vendor_idx" ON "vendor_documents" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "vendor_doc_status_idx" ON "vendor_documents" USING btree ("verification_status");--> statement-breakpoint
CREATE INDEX "vendor_doc_type_idx" ON "vendor_documents" USING btree ("vendor_id","document_type");