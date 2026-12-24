import type {
  AvailabilityBlockType,
  BookingLeadSource,
  BookingStatus,
  BusinessMediaKind,
  BusinessMediaPlacement,
  BusinessMemberRole,
  BusinessType,
  ContractSignerRole,
  ContractStatus,
  DateString,
  Json,
  PaymentRefundStatus,
  PaymentStatus,
  PaymentType,
  PreferredVendorStatus,
  PricingType,
  SubscriptionPlanTier,
  SubscriptionStatus,
  Timestamp,
  UUID,
} from "./shared";

export interface Profile {
  id: UUID;
  full_name: string;
  email: string | null;
  phone: string | null;
  avatar_url: string | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface PlatformAdmin {
  user_id: UUID;
  granted_at: Timestamp;
  granted_by: string;
}

export interface Business {
  id: UUID;
  owner_id: UUID;
  business_type: BusinessType;
  name: string;
  slug: string;
  category: string;
  description: string | null;
  city: string;
  state: string;
  service_radius_miles: number | null;
  capacity_max: number | null;
  allow_overlapping_bookings: boolean;
  is_published: boolean;
  archived_at: Timestamp | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface BusinessMember {
  id: UUID;
  business_id: UUID;
  user_id: UUID;
  role: BusinessMemberRole;
  created_at: Timestamp;
}

export interface BusinessMedia {
  id: UUID;
  business_id: UUID;
  offering_id: UUID | null;
  placement: BusinessMediaPlacement;
  media_kind: BusinessMediaKind;
  storage_path: string;
  url: string;
  alt_text: string | null;
  caption: string | null;
  sort_order: number;
  is_featured: boolean;
  uploaded_by: UUID | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface BusinessIntegration {
  id: UUID;
  business_id: UUID;
  stripe_account_id: string | null;
  stripe_charges_enabled: boolean;
  stripe_payouts_enabled: boolean;
  stripe_onboarding_completed: boolean;
  metadata: Json;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface PreferredVendor {
  id: UUID;
  venue_id: UUID;
  contractor_id: UUID;
  status: PreferredVendorStatus;
  created_by: UUID | null;
  display_label: string | null;
  sort_order: number;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface Offering {
  id: UUID;
  business_id: UUID;
  title: string;
  description: string | null;
  pricing_type: PricingType;
  base_price_cents: number;
  weekend_price_cents: number | null;
  deposit_percent: number;
  pricing_config: Json;
  media_urls: string[];
  is_active: boolean;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface Event {
  id: UUID;
  customer_id: UUID;
  title: string;
  event_date: DateString | null;
  guest_count: number | null;
  location_city: string;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface Booking {
  id: UUID;
  event_id: UUID | null;
  customer_id: UUID;
  business_id: UUID;
  offering_id: UUID | null;
  lead_source: BookingLeadSource;
  status: BookingStatus;
  currency: string;
  event_start: Timestamp;
  event_end: Timestamp;
  subtotal_cents: number;
  total_cents: number;
  deposit_cents: number;
  platform_fee_cents: number;
  notes: string | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface BookingLineItem {
  id: UUID;
  booking_id: UUID;
  offering_id: UUID | null;
  title: string;
  description: string | null;
  quantity: number;
  unit_price_cents: number;
  subtotal_cents: number | null;
  sort_order: number;
  created_at: Timestamp;
}

export interface AvailabilityBlock {
  id: UUID;
  business_id: UUID;
  offering_id: UUID | null;
  resource_key: string;
  booking_id: UUID | null;
  start_at: Timestamp;
  end_at: Timestamp;
  block_type: AvailabilityBlockType;
  is_active: boolean;
  expires_at: Timestamp | null;
  created_at: Timestamp;
}

export interface Contract {
  id: UUID;
  booking_id: UUID;
  version_number: number;
  status: ContractStatus;
  document_url: string | null;
  terms_snapshot: string | null;
  supersedes_contract_id: UUID | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface ContractSignature {
  id: UUID;
  contract_id: UUID;
  signer_user_id: UUID;
  signer_role: ContractSignerRole;
  signed_at: Timestamp;
  terms_hash: string;
  audit_metadata: Json;
}

export interface Payment {
  id: UUID;
  booking_id: UUID;
  payer_id: UUID;
  currency: string;
  payment_type: PaymentType;
  status: PaymentStatus;
  amount_cents: number;
  platform_fee_cents: number;
  stripe_payment_intent_id: string | null;
  stripe_checkout_session_id: string | null;
  stripe_charge_id: string | null;
  stripe_transfer_id: string | null;
  failure_reason: string | null;
  processed_at: Timestamp | null;
  created_at: Timestamp;
}

export interface PaymentRefund {
  id: UUID;
  payment_id: UUID;
  stripe_refund_id: string | null;
  amount_cents: number;
  status: PaymentRefundStatus;
  reason: string | null;
  created_at: Timestamp;
}

export interface PaymentCheckout {
  payment_id: UUID;
  stripe_destination_account_id: string;
  availability_block_id: UUID;
  return_origin: string;
}

export interface StripeWebhookEvent {
  event_id: string;
  event_type: string;
  payload: Json;
  processed_at: Timestamp;
}

export interface Subscription {
  id: UUID;
  business_id: UUID;
  plan_tier: SubscriptionPlanTier;
  status: SubscriptionStatus;
  stripe_subscription_id: string | null;
  current_period_end: Timestamp | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface Message {
  id: UUID;
  booking_id: UUID;
  sender_id: UUID;
  body: string;
  attachments: Json;
  read_at: Timestamp | null;
  created_at: Timestamp;
}