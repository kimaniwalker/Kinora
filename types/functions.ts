import type { Json, Timestamp, UUID } from "./shared";

export type BusinessAvailability = {
  busy_start: Timestamp;
  busy_end: Timestamp;
  availability_status: "unavailable";
};

export type QuoteLineItem = {
  title: string;
  description?: string | null;
  quantity?: number;
  unit_price_cents: number;
  offering_id?: UUID | null;
};

export type FunctionDefinitions = {
  is_platform_admin: {
    Args: Record<string, never>;
    Returns: boolean;
  };
  is_business_member: {
    Args: {
      b_id: UUID;
      allowed_roles?: string[];
    };
    Returns: boolean;
  };
  is_booking_participant: {
    Args: { bk_id: UUID };
    Returns: boolean;
  };
  get_business_availability: {
    Args: {
      p_business_id: UUID;
      p_start_date: Timestamp;
      p_end_date: Timestamp;
      p_resource_key?: string;
    };
    Returns: BusinessAvailability[];
  };
  create_booking_inquiry: {
    Args: {
      p_business_id: UUID;
      p_event_start: Timestamp;
      p_event_end: Timestamp;
      p_event_id?: UUID | null;
      p_offering_id?: UUID | null;
      p_notes?: string | null;
      p_lead_source?: string;
    };
    Returns: UUID;
  };
  issue_booking_quote: {
    Args: {
      p_booking_id: UUID;
      p_line_items: Json;
      p_deposit_cents: number;
    };
    Returns: undefined;
  };
  accept_booking_quote: {
    Args: { p_booking_id: UUID };
    Returns: undefined;
  };
  mark_messages_read: {
    Args: { p_booking_id: UUID };
    Returns: number;
  };
  reserve_booking_checkout: {
    Args: {
      p_booking_id: UUID;
      p_customer_id: UUID;
      p_destination_account_id: string;
      p_return_origin: string;
    };
    Returns: Json;
  };
  reconcile_booking_checkout: {
    Args: {
      p_event_id: string;
      p_event_type: string;
      p_payment_id: UUID;
      p_session_id: string;
      p_payment_intent_id: string | null;
      p_charge_id: string | null;
      p_transfer_id: string | null;
      p_amount_cents: number;
      p_currency: string;
      p_destination_account_id: string;
      p_outcome: "pending" | "succeeded" | "failed";
    };
    Returns: undefined;
  };
};

export type FunctionName = keyof FunctionDefinitions;
export type FunctionArgs<Name extends FunctionName> = FunctionDefinitions[Name]["Args"];
export type FunctionReturns<Name extends FunctionName> = FunctionDefinitions[Name]["Returns"];
export type IssueBookingQuoteInput = Omit<
  FunctionArgs<"issue_booking_quote">,
  "p_line_items"
> & { p_line_items: QuoteLineItem[] };