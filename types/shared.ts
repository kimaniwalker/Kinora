export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UUID = string;
export type DateString = string;
export type Timestamp = string;

export type BusinessType = "contractor" | "venue";
export type BusinessMemberRole = "owner" | "manager" | "staff";
export type BusinessMediaPlacement = "logo" | "cover" | "gallery";
export type BusinessMediaKind = "image" | "video";
export type PreferredVendorStatus = "invited" | "approved" | "declined" | "removed";
export type PricingType =
  | "flat"
  | "hourly"
  | "daily"
  | "per_person"
  | "per_item"
  | "custom_quote"
  | "starting_at";
export type BookingLeadSource = "marketplace" | "direct";
export type BookingStatus =
  | "inquiry"
  | "quoted"
  | "accepted"
  | "deposit_pending"
  | "confirmed"
  | "completed"
  | "cancelled"
  | "rejected"
  | "expired";
export type AvailabilityBlockType = "booked" | "manual_block" | "tentative_hold";
export type ContractStatus = "draft" | "sent" | "signed" | "superseded" | "voided";
export type ContractSignerRole = "customer" | "business";
export type PaymentType = "deposit" | "balance" | "additional_charge";
export type PaymentStatus =
  | "pending"
  | "succeeded"
  | "failed"
  | "partially_refunded"
  | "refunded";
export type PaymentRefundStatus = "pending" | "succeeded" | "failed" | "cancelled";
export type SubscriptionPlanTier = "free_beta" | "pro" | "venue_pro";
export type SubscriptionStatus = "active" | "past_due" | "cancelled" | "trialing";