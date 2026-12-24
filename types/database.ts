import type {
    AvailabilityBlock,
    Booking,
    BookingLineItem,
    Business,
    BusinessIntegration,
    BusinessMedia,
    BusinessMember,
    Contract,
    ContractSignature,
    Event,
    Message,
    Offering,
    Payment,
    PaymentCheckout,
    PaymentRefund,
    PlatformAdmin,
    PreferredVendor,
    Profile,
    StripeWebhookEvent,
    Subscription,
} from "./tables";

type TableDefinition<
    TableRow,
    RequiredColumns extends keyof TableRow,
    GeneratedColumns extends Exclude<keyof TableRow, RequiredColumns> = never,
> = {
    Row: TableRow;
    Insert: Pick<TableRow, RequiredColumns> &
    Partial<Omit<TableRow, RequiredColumns | GeneratedColumns>> & {
        [Column in GeneratedColumns]?: never;
    };
    Update: Partial<Omit<TableRow, GeneratedColumns>> & {
        [Column in GeneratedColumns]?: never;
    };
};

export type TableDefinitions = {
    profiles: TableDefinition<Profile, "id">;
    platform_admins: TableDefinition<PlatformAdmin, "user_id">;
    businesses: TableDefinition<
        Business,
        "owner_id" | "business_type" | "name" | "slug" | "category"
    >;
    business_media: TableDefinition<BusinessMedia, "business_id" | "storage_path" | "url">;
    business_members: TableDefinition<BusinessMember, "business_id" | "user_id" | "role">;
    business_integrations: TableDefinition<BusinessIntegration, "business_id">;
    preferred_vendors: TableDefinition<PreferredVendor, "venue_id" | "contractor_id">;
    offerings: TableDefinition<Offering, "business_id" | "title" | "base_price_cents">;
    events: TableDefinition<Event, "customer_id" | "title">;
    bookings: TableDefinition<
        Booking,
        "customer_id" | "business_id" | "event_start" | "event_end"
    >;
    booking_line_items: TableDefinition<
        BookingLineItem,
        "booking_id" | "title" | "unit_price_cents",
        "subtotal_cents"
    >;
    availability_blocks: TableDefinition<
        AvailabilityBlock,
        "business_id" | "start_at" | "end_at"
    >;
    contracts: TableDefinition<Contract, "booking_id">;
    contract_signatures: TableDefinition<
        ContractSignature,
        "contract_id" | "signer_user_id" | "signer_role" | "terms_hash"
    >;
    payments: TableDefinition<
        Payment,
        "booking_id" | "payer_id" | "payment_type" | "amount_cents"
    >;
    payment_refunds: TableDefinition<PaymentRefund, "payment_id" | "amount_cents">;
    payment_checkouts: TableDefinition<PaymentCheckout, keyof PaymentCheckout>;
    stripe_webhook_events: TableDefinition<StripeWebhookEvent, "event_id" | "event_type">;
    subscriptions: TableDefinition<Subscription, "business_id">;
    messages: TableDefinition<Message, "booking_id" | "sender_id" | "body">;
};

export type TableName = keyof TableDefinitions;
export type Row<Name extends TableName> = TableDefinitions[Name]["Row"];
export type Insert<Name extends TableName> = TableDefinitions[Name]["Insert"];
export type Update<Name extends TableName> = TableDefinitions[Name]["Update"];