export type AdminRole = 'SUPER_ADMIN' | 'REGISTRATION_ADMIN' | 'EVENT_STAFF';

export type RegistrationStatus = 'PENDING_PAYMENT' | 'CONFIRMED' | 'CANCELLED';
export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'CANCELLED' | 'REFUNDED';

export interface WhyAttendItem {
  id: string;
  number: string;
  title: string;
  description: string;
  metric: string;
}

export interface HighlightItem {
  id: string;
  title: string;
  subtitle: string;
  day: string;
}

export interface TargetAudienceItem {
  id: string;
  title: string;
  description: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface ContactInfo {
  email: string;
  phone: string;
  officeAddress: string;
  website: string;
  helplineHours: string;
}

export interface WallSettings {
  enabled: boolean;
  showCategory: boolean;
  showDesignation: boolean;
  showCompany: boolean;
  maxCards: number;
}

export interface SpeakerItem {
  id: string;
  name: string;
  image_url: string;
  time_label: string;
  topic: string;
}

export interface SponsorItem {
  id: string;
  name: string;
  tier?: string;
  logo_url?: string;
  image_url?: string;
}

export type SessionType =
  | 'KEYNOTE'
  | 'MASTERCLASS'
  | 'WORKSHOP'
  | 'EXPO'
  | 'PITCH'
  | 'NETWORKING'
  | 'AWARDS'
  | 'SPORTS';

export interface ProgramSession {
  id: string;
  day_date: string; // '2027-01-08' | '2027-01-09'
  slot_id: string; // Groups concurrent sessions running at the same time
  time_label: string;
  session_type: SessionType;
  track_name: string;
  title: string;
  speaker: string;
  venue_room: string;
  description: string;
  capacity: number;
  sort_order: number;
  preference_count?: number;
  preference_percent?: number;
  slot_total_preferences?: number;
}

export interface MarketingPreferences {
  email: boolean;
  whatsapp: boolean;
  sms: boolean;
  partner_updates: boolean;
}

export interface EventSettings {
  id: number;
  event_title: string;
  tagline: string;
  organiser_name: string;
  start_date: string;
  end_date: string;
  dates_display: string;
  venue_name: string;
  venue_city: string;
  venue_address: string;
  venue_map_url: string;
  currency: string;
  hero_heading: string;
  hero_subheading: string;
  early_bird_banner: string;
  about_title: string;
  about_content: string;
  about_ecosystem: string;
  calendar_title?: string;
  calendar_subtitle?: string;
  why_attend: WhyAttendItem[];
  highlights: HighlightItem[];
  target_audience: TargetAudienceItem[];
  faqs: FaqItem[];
  speakers?: SpeakerItem[];
  sponsors?: SponsorItem[];
  contact: ContactInfo;
  terms_content: string;
  privacy_content: string;
  mig_logo_url: string;
  bizcon_logo_url: string;
  registration_open: boolean;
  registration_closed_message: string;
  max_capacity: number;
  map_city_min_threshold: number;
  wall_settings: WallSettings;
}

export interface RegistrationCategory {
  id: string;
  name: string;
  description: string;
  fee_inr: number;
  early_bird_fee_inr: number | null;
  early_bird_until: string | null;
  discount_percent: number;
  discount_label: string;
  capacity: number | null;
  active: boolean;
  sort_order: number;
  effective_fee_inr?: number;
  confirmed_count?: number;
}

export interface PublicRegistrationCard {
  id: string;
  registration_number: string;
  full_name: string;
  company: string;
  designation: string;
  industry: string;
  city: string;
  state: string;
  category_name: string;
  profile_image: string | null;
  confirmed_at: string;
}

export interface CityMapStat {
  city: string;
  state: string;
  lat: number;
  lng: number;
  count: number;
  aggregatedIntoState: boolean;
  publicDelegates: PublicRegistrationCard[];
}

export interface StateMapStat {
  state: string;
  code: string;
  totalCount: number;
  aggregatedMinorCitiesCount: number;
  categories: Record<string, number>;
  industries: Record<string, number>;
  cities: CityMapStat[];
}

export interface PublicMapPayload {
  totalConfirmed: number;
  statesRepresented: number;
  citiesRepresented: number;
  minAggregationThreshold: number;
  categoryBreakdown: Record<string, number>;
  industryBreakdown: Record<string, number>;
  states: StateMapStat[];
  cities: CityMapStat[];
}

export interface BadgeLayerElement {
  id: string;
  type: 'text' | 'image' | 'photo' | 'logo_mig' | 'logo_bizcon' | 'qr' | 'chevron_motif' | 'shape';
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  zIndex: number;
  locked: boolean;
  visible: boolean;
  textTemplate?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  color?: string;
  backgroundColor?: string;
  borderColor?: string;
  textAlign?: 'left' | 'center' | 'right';
  borderRadius?: number;
  opacity?: number;
}

export interface BadgeCanvasConfig {
  width: number;
  height: number;
  backgroundColor: string;
  backgroundGradientEnd: string;
  showScanlines: boolean;
  backgroundImageUrl: string;
  elements: BadgeLayerElement[];
}

export interface BadgeTemplate {
  id: string;
  name: string;
  version: number;
  is_active: boolean;
  show_designation: boolean;
  show_city: boolean;
  mig_logo_url: string;
  bizcon_logo_url: string;
  square_config: BadgeCanvasConfig;
  portrait_config: BadgeCanvasConfig;
  updated_at: string;
}

export type StayOptionType = 'NONE' | 'FLAME_UNIVERSITY' | 'OXFORD_GOLF_CLUB';
export type PickupDropOptionType = 'NONE' | 'PUNE_AIRPORT' | 'PUNE_STATION' | 'REQUEST_LATER';

export interface AttendeeTicketPayload {
  id: string;
  registration_number: string | null;
  opaque_qr_token: string;
  first_name?: string;
  middle_name?: string;
  last_name?: string;
  full_name: string;
  email?: string;
  phone?: string;
  company: string;
  gstin?: string;
  wants_gst_invoice?: boolean;
  billing_address?: string;
  company_legal_name?: string;
  gst_prompt_answered?: boolean;
  gst_invoice_downloaded?: boolean;
  is_mig_member?: boolean;
  mig_member_number?: string;
  interested_mig_national_membership?: boolean;
  interested_business_expo?: boolean;
  expo_stall_status?: 'NONE' | 'PENDING' | 'ALLOTTED' | 'REJECTED';
  expo_requested_at?: string;
  expo_decided_at?: string;
  referral_code?: string;
  referral_member_name?: string;
  designation: string;
  industry: string;
  city: string;
  state: string;
  category_id: string;
  category_name: string;
  base_fee_inr?: number;
  stay_option?: StayOptionType;
  stay_fee_inr?: number;
  pickup_drop_option?: PickupDropOptionType;
  subtotal_fee_inr?: number;
  gst_amount_inr?: number;
  locked_fee_inr: number;
  profile_image_data: string;
  consent_public_profile: boolean;
  consent_public_photo: boolean;
  marketing_preferences?: MarketingPreferences;
  selected_sessions?: string[];
  registration_status: RegistrationStatus;
  payment_status: PaymentStatus;
  is_test_payment: boolean;
  pass_email_sent?: boolean;
  created_at: string;
  confirmed_at: string | null;
  payment_link_url: string | null;
  payment_reference_id: string | null;
  ccavenue_checkout?: {
    actionUrl: string;
    encRequest: string;
    accessCode: string;
    merchantId: string;
    orderId: string;
    isConfigured: boolean;
  } | null;
  qr_code_data_url: string | null;
  badge_template: BadgeTemplate;
  generated_badge?: {
    square_image_data: string;
    portrait_image_data: string;
    template_version: number;
    generated_at: string;
  } | null;
  attendance: {
    event_date: string;
    session_id?: string | null;
    session_title?: string | null;
    check_in_time: string;
    status: string;
  }[];
}

export interface MigMemberRecord {
  id: string;
  sr_no: string;
  membership_no: string;
  first_name: string;
  last_name: string;
  mobile_number: string;
  used_as_member?: number;
  used_as_referral?: number;
  total_uses?: number;
  created_at: string;
}

export interface VmConfig {
  title: string;
  subtitle: string;
  purpose: string;
  final_presentations_label: string;
  about_paragraphs: string[];
  sections: {
    key: 'SCALE_UP' | 'NEW_IDEA';
    name: string;
    who_can_apply: string;
    what_they_present: string;
  }[];
  process_steps: { heading: string; body: string }[];
  jury_members: { name: string; role: string }[];
  jury_note: string;
  presentation_format_points: string[];
  benefits: string[];
  scale_up_questions: string[];
  new_idea_questions: string[];
}

export interface VmApplicationRecord {
  id: string;
  application_ref: string;
  section_key: 'SCALE_UP' | 'NEW_IDEA';
  section_label: string;
  full_name: string;
  phone: string;
  email: string;
  city: string;
  venture_name: string;
  website_or_linkedin: string;
  current_role: string;
  media_link: string;
  attachment_name: string;
  has_attachment?: boolean;
  answers: { question: string; answer: string }[];
  screening_status: 'SUBMITTED' | 'SHORTLISTED' | 'SELECTED_FINALIST' | 'NOT_SELECTED';
  screening_notes: string;
  screened_by: string;
  screened_at: string;
  registration_id: string;
  created_at: string;
}
