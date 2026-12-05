export type Role = "attendee" | "staff" | "organizer";

export interface Me {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: Role;
}

export interface TokenPair {
  access: string;
  refresh: string;
}

export interface SignupPayload {
  username: string;
  email: string;
  password: string;
  first_name: string;
  last_name: string;
}

export interface TicketType {
  id: number;
  name: string;
  price_idr: number;
  quota: number;
  remaining: number;
}

export interface EventItem {
  id: number;
  name: string;
  venue: string;
  starts_at: string;
  ends_at: string;
  is_published: boolean;
  ticket_types: TicketType[];
}

export interface Registration {
  id: string;
  event: number;
  event_name: string;
  ticket_name: string;
  status: "registered" | "cancelled";
  qr_token: string;
  created_at: string;
}

export interface CheckInResult {
  attendee_name: string;
  attendee_email: string; // masked by the API
  ticket: string;
  checked_in_at: string;
  already_checked_in: boolean;
}

export interface ReportRow {
  id: number;
  name: string;
  quota: number;
  registered: number;
  checked_in: number;
}

export interface EventReport {
  event: number;
  ticket_types: ReportRow[];
}
