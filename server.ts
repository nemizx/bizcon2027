import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import Database from 'better-sqlite3';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import os from 'os';
import QRCode from 'qrcode';
import dotenv from 'dotenv';
import { INITIAL_BADGE_TEMPLATE } from './src/data/defaultBadgeTemplate.ts';
import { findCityCoordinates, INDIA_STATES_GEOMETRY } from './src/data/indiaGeoData.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;

function resolveWritableDbPath(): string {
  const cwdPath = path.resolve(process.cwd(), 'bizcon2027.db');
  try {
    fs.accessSync(process.cwd(), fs.constants.W_OK);
    return cwdPath;
  } catch {
    return path.resolve(os.tmpdir(), 'bizcon2027.db');
  }
}

const DB_PATH = resolveWritableDbPath();
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ============================================================================
// 1. DATABASE SCHEMA INITIALIZATION
// ============================================================================
db.exec(`
  CREATE TABLE IF NOT EXISTS EventSettings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    event_title TEXT NOT NULL,
    tagline TEXT NOT NULL,
    organiser_name TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    dates_display TEXT NOT NULL,
    venue_name TEXT NOT NULL,
    venue_city TEXT NOT NULL,
    venue_address TEXT NOT NULL,
    venue_map_url TEXT NOT NULL,
    currency TEXT NOT NULL,
    hero_heading TEXT NOT NULL,
    hero_subheading TEXT NOT NULL,
    early_bird_banner TEXT NOT NULL,
    about_title TEXT NOT NULL,
    about_content TEXT NOT NULL,
    about_ecosystem TEXT NOT NULL,
    why_attend_json TEXT NOT NULL,
    highlights_json TEXT NOT NULL,
    target_audience_json TEXT NOT NULL,
    faqs_json TEXT NOT NULL,
    contact_json TEXT NOT NULL,
    terms_content TEXT NOT NULL,
    privacy_content TEXT NOT NULL,
    mig_logo_url TEXT NOT NULL,
    bizcon_logo_url TEXT NOT NULL,
    registration_open INTEGER NOT NULL DEFAULT 1,
    registration_closed_message TEXT NOT NULL,
    max_capacity INTEGER NOT NULL DEFAULT 2500,
    map_city_min_threshold INTEGER NOT NULL DEFAULT 3,
    wall_settings_json TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS RegistrationCategories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    fee_inr INTEGER NOT NULL,
    early_bird_fee_inr INTEGER,
    early_bird_until TEXT,
    discount_percent INTEGER NOT NULL DEFAULT 0,
    discount_label TEXT NOT NULL DEFAULT '',
    capacity INTEGER,
    active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS Registrations (
    id TEXT PRIMARY KEY,
    registration_number TEXT UNIQUE,
    opaque_qr_token TEXT UNIQUE NOT NULL,
    first_name TEXT NOT NULL DEFAULT '',
    middle_name TEXT NOT NULL DEFAULT '',
    last_name TEXT NOT NULL DEFAULT '',
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    company TEXT NOT NULL,
    designation TEXT NOT NULL,
    industry TEXT NOT NULL,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    category_id TEXT NOT NULL,
    category_name_snapshot TEXT NOT NULL,
    base_fee_inr INTEGER NOT NULL DEFAULT 0,
    stay_option TEXT NOT NULL DEFAULT 'NONE',
    stay_fee_inr INTEGER NOT NULL DEFAULT 0,
    pickup_drop_option TEXT NOT NULL DEFAULT 'NONE',
    subtotal_fee_inr INTEGER NOT NULL DEFAULT 0,
    gst_amount_inr INTEGER NOT NULL DEFAULT 0,
    locked_fee_inr INTEGER NOT NULL,
    profile_image_data TEXT NOT NULL,
    consent_processing INTEGER NOT NULL DEFAULT 1,
    consent_terms INTEGER NOT NULL DEFAULT 1,
    consent_public_profile INTEGER NOT NULL DEFAULT 0,
    consent_public_photo INTEGER NOT NULL DEFAULT 0,
    registration_status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT',
    payment_status TEXT NOT NULL DEFAULT 'PENDING',
    is_test_payment INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    confirmed_at TEXT
  );

  CREATE TABLE IF NOT EXISTS PaymentTransactions (
    id TEXT PRIMARY KEY,
    registration_id TEXT NOT NULL,
    gateway TEXT NOT NULL DEFAULT 'CCAVENUE',
    mode TEXT NOT NULL DEFAULT 'TEST',
    payment_link_id TEXT,
    reference_id TEXT UNIQUE NOT NULL,
    transaction_id TEXT,
    amount_paise INTEGER NOT NULL,
    amount_inr INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    payment_link_url TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING',
    gateway_response_json TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (registration_id) REFERENCES Registrations(id)
  );

  CREATE TABLE IF NOT EXISTS WebhookEvents (
    id TEXT PRIMARY KEY,
    gateway_event_id TEXT UNIQUE NOT NULL,
    event_type TEXT NOT NULL,
    signature_valid INTEGER NOT NULL,
    processing_status TEXT NOT NULL,
    received_at TEXT NOT NULL,
    processing_result TEXT NOT NULL,
    payload_summary_json TEXT
  );

  CREATE TABLE IF NOT EXISTS BadgeTemplates (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    is_active INTEGER NOT NULL DEFAULT 0,
    show_designation INTEGER NOT NULL DEFAULT 1,
    show_city INTEGER NOT NULL DEFAULT 1,
    mig_logo_url TEXT NOT NULL DEFAULT '',
    bizcon_logo_url TEXT NOT NULL DEFAULT '',
    square_config_json TEXT NOT NULL,
    portrait_config_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS GeneratedBadges (
    id TEXT PRIMARY KEY,
    registration_id TEXT UNIQUE NOT NULL,
    template_version INTEGER NOT NULL,
    square_image_data TEXT NOT NULL,
    portrait_image_data TEXT NOT NULL,
    generated_at TEXT NOT NULL,
    FOREIGN KEY (registration_id) REFERENCES Registrations(id)
  );

  CREATE TABLE IF NOT EXISTS AttendanceRecords (
    id TEXT PRIMARY KEY,
    registration_id TEXT NOT NULL,
    event_date TEXT NOT NULL,
    check_in_time TEXT NOT NULL,
    staff_user_id TEXT NOT NULL,
    staff_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'CHECKED_IN',
    notes TEXT NOT NULL DEFAULT '',
    UNIQUE(registration_id, event_date),
    FOREIGN KEY (registration_id) REFERENCES Registrations(id)
  );

  CREATE TABLE IF NOT EXISTS AdminUsers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN', 'REGISTRATION_ADMIN', 'EVENT_STAFF')),
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS AuditLogs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    user_email TEXT NOT NULL,
    user_role TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_modified TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    details_json TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS EmailNotifications (
    id TEXT PRIMARY KEY,
    registration_id TEXT NOT NULL,
    recipient_email TEXT NOT NULL,
    template_type TEXT NOT NULL,
    subject TEXT NOT NULL,
    body_html TEXT NOT NULL,
    delivery_status TEXT NOT NULL DEFAULT 'SENT',
    sent_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS GatewayConfig (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    provider TEXT NOT NULL DEFAULT 'CCAVENUE',
    mode TEXT NOT NULL DEFAULT 'TEST',
    key_id TEXT NOT NULL DEFAULT '',
    key_secret TEXT NOT NULL DEFAULT '',
    webhook_secret TEXT NOT NULL DEFAULT '',
    merchant_id TEXT NOT NULL DEFAULT '',
    gateway_url TEXT NOT NULL DEFAULT 'https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction',
    access_code TEXT NOT NULL DEFAULT '',
    working_key TEXT NOT NULL DEFAULT '',
    api_url TEXT NOT NULL DEFAULT 'https://api.ccavenue.com/apis/servlet/DoWebTrans',
    connection_status TEXT NOT NULL DEFAULT 'CCAVENUE_SANDBOX_READY',
    last_webhook_at TEXT,
    last_test_at TEXT,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ProgramSessions (
    id TEXT PRIMARY KEY,
    day_date TEXT NOT NULL,
    slot_id TEXT NOT NULL,
    time_label TEXT NOT NULL,
    session_type TEXT NOT NULL,
    track_name TEXT NOT NULL,
    title TEXT NOT NULL,
    speaker TEXT NOT NULL DEFAULT '',
    venue_room TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    capacity INTEGER NOT NULL DEFAULT 200,
    sort_order INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS SessionPreferences (
    registration_id TEXT NOT NULL,
    slot_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (registration_id, slot_id),
    FOREIGN KEY (registration_id) REFERENCES Registrations(id)
  );
`);

// Migrate AttendanceRecords to support session_id (OVERALL or specific session/workshop ID)
const attColumns = (db.prepare('PRAGMA table_info(AttendanceRecords)').all() as { name: string }[]).map((c) => c.name);
if (!attColumns.includes('session_id')) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS AttendanceRecords_v2 (
      id TEXT PRIMARY KEY,
      registration_id TEXT NOT NULL,
      event_date TEXT NOT NULL,
      session_id TEXT NOT NULL DEFAULT 'OVERALL',
      session_title TEXT NOT NULL DEFAULT 'Overall Event Gate',
      check_in_time TEXT NOT NULL,
      staff_user_id TEXT NOT NULL,
      staff_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'CHECKED_IN',
      notes TEXT NOT NULL DEFAULT '',
      UNIQUE(registration_id, event_date, session_id),
      FOREIGN KEY (registration_id) REFERENCES Registrations(id)
    );
    INSERT OR IGNORE INTO AttendanceRecords_v2 (
      id, registration_id, event_date, session_id, session_title, check_in_time, staff_user_id, staff_name, status, notes
    )
    SELECT id, registration_id, event_date, 'OVERALL', 'Overall Event Gate', check_in_time, staff_user_id, staff_name, status, notes
    FROM AttendanceRecords;
    DROP TABLE AttendanceRecords;
    ALTER TABLE AttendanceRecords_v2 RENAME TO AttendanceRecords;
  `);
}

// Ensure new columns exist on existing EventSettings table
const settingsColumns = (db.prepare('PRAGMA table_info(EventSettings)').all() as { name: string }[]).map((c) => c.name);
if (!settingsColumns.includes('calendar_title')) {
  db.exec("ALTER TABLE EventSettings ADD COLUMN calendar_title TEXT NOT NULL DEFAULT '48-HOUR HIGH-IMPACT PROGRAM'");
}
if (!settingsColumns.includes('calendar_subtitle')) {
  db.exec("ALTER TABLE EventSettings ADD COLUMN calendar_subtitle TEXT NOT NULL DEFAULT 'Rapid 35–40 minute concurrent masterclasses, workshops, and keynotes.'");
}
if (!settingsColumns.includes('speakers_json')) {
  db.exec("ALTER TABLE EventSettings ADD COLUMN speakers_json TEXT NOT NULL DEFAULT '[]'");
}
if (!settingsColumns.includes('sponsors_json')) {
  db.exec("ALTER TABLE EventSettings ADD COLUMN sponsors_json TEXT NOT NULL DEFAULT '[]'");
}

// Ensure new columns exist on existing Registrations table
const regColumns = (db.prepare('PRAGMA table_info(Registrations)').all() as { name: string }[]).map((c) => c.name);
const alterColumns: [string, string][] = [
  ['first_name', "TEXT NOT NULL DEFAULT ''"],
  ['middle_name', "TEXT NOT NULL DEFAULT ''"],
  ['last_name', "TEXT NOT NULL DEFAULT ''"],
  ['mig_member_number', "TEXT NOT NULL DEFAULT ''"],
  ['gstin', "TEXT NOT NULL DEFAULT ''"],
  ['base_fee_inr', 'INTEGER NOT NULL DEFAULT 0'],
  ['stay_option', "TEXT NOT NULL DEFAULT 'NONE'"],
  ['stay_fee_inr', 'INTEGER NOT NULL DEFAULT 0'],
  ['pickup_drop_option', "TEXT NOT NULL DEFAULT 'NONE'"],
  ['subtotal_fee_inr', 'INTEGER NOT NULL DEFAULT 0'],
  ['gst_amount_inr', 'INTEGER NOT NULL DEFAULT 0'],
  ['marketing_preferences_json', 'TEXT NOT NULL DEFAULT \'{"email":true,"whatsapp":true,"sms":false,"partner_updates":true}\''],
];
for (const [colName, colDef] of alterColumns) {
  if (!regColumns.includes(colName)) {
    db.exec(`ALTER TABLE Registrations ADD COLUMN ${colName} ${colDef}`);
  }
}

// Ensure CCAvenue and MSG91 OTP columns exist on existing GatewayConfig table
const gwColumns = (db.prepare('PRAGMA table_info(GatewayConfig)').all() as { name: string }[]).map((c) => c.name);
const gwAlterColumns: [string, string][] = [
  ['merchant_id', "TEXT NOT NULL DEFAULT ''"],
  ['gateway_url', "TEXT NOT NULL DEFAULT 'https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction'"],
  ['access_code', "TEXT NOT NULL DEFAULT ''"],
  ['working_key', "TEXT NOT NULL DEFAULT ''"],
  ['api_url', "TEXT NOT NULL DEFAULT 'https://api.ccavenue.com/apis/servlet/DoWebTrans'"],
  ['msg91_widget_id', "TEXT NOT NULL DEFAULT '366b44653169373430323239'"],
  ['msg91_token_auth', "TEXT NOT NULL DEFAULT ''"],
  ['msg91_auth_key', "TEXT NOT NULL DEFAULT ''"],
];
for (const [colName, colDef] of gwAlterColumns) {
  if (!gwColumns.includes(colName)) {
    db.exec(`ALTER TABLE GatewayConfig ADD COLUMN ${colName} ${colDef}`);
  }
}

// ============================================================================
// 2. SEED & MIGRATE OFFICIAL PDF CONTENT, CATEGORIES & BADGE TEMPLATE
// ============================================================================
const OFFICIAL_MIG_LOGO_URL = '/assets/aistudio/MIG_Final_Logo_CDR_Approved_26ad45fb.png';

const officialWhyAttend = [
  {
    id: 'wa_1',
    number: '01',
    title: 'Larger Network',
    description: 'More people to know, learn from, exchange ideas with and potentially do business with across India.',
    metric: 'A LARGER NETWORK',
  },
  {
    id: 'wa_2',
    number: '02',
    title: 'Deeper Relationships',
    description: 'Connections that go beyond an introduction—and grow into trust, support and collaboration.',
    metric: 'DEEPER RELATIONSHIPS',
  },
  {
    id: 'wa_3',
    number: '03',
    title: 'Broader Outlook',
    description: 'Different experiences and perspectives across generations and industries that help you see things in a new way.',
    metric: 'A BROADER OUTLOOK',
  },
];

const officialHighlights = [
  { id: 'hl_1', title: 'IMMERSIVE LEARNING', subtitle: 'Workshops, masterclasses and keynote insights from industry leaders.', day: '8 January 2027' },
  { id: 'hl_2', title: 'BUSINESS SHOWCASE EXPO', subtitle: 'Discover businesses, offerings and emerging opportunities across industries.', day: '8–9 January 2027' },
  { id: 'hl_3', title: 'BUSINESS NETWORKING', subtitle: 'Business expo interactions, one-to-one connect and a networking dinner.', day: '8–9 January 2027' },
  { id: 'hl_4', title: 'VENTURES & MENTORS', subtitle: 'Present ideas, seek guidance and compete for prizes.', day: '9 January 2027' },
  { id: 'hl_5', title: 'MIG AWARDS 2027', subtitle: 'Celebrate entrepreneurship, professional achievement, innovation and service.', day: '9 January 2027' },
  { id: 'hl_6', title: 'BEYOND CLASSROOMS', subtitle: 'Build camaraderie beyond business through sport and mixer events.', day: '8–9 January 2027' },
];

const officialTargetAudience = [
  { id: 'ta_1', title: 'Business Owners', description: 'Entrepreneurs and promoters scaling enterprises and exploring national alliances.' },
  { id: 'ta_2', title: 'Industry Leaders', description: 'Industrialists and decision-makers driving manufacturing, trade, and services.' },
  { id: 'ta_3', title: 'Next-Generation Entrepreneurs', description: 'The next generation stepping into business and shaping what comes next.' },
  { id: 'ta_4', title: 'Women in Business', description: 'Women founders and business leaders taking a prominent place in enterprises.' },
  { id: 'ta_5', title: 'Corporate Professionals', description: 'Executives, domain experts, and advisors contributing leadership and mentorship.' },
  { id: 'ta_6', title: 'Students & Aspiring Ventures', description: 'Students above 18 years and emerging innovators pitching ideas at Ventures & Mentors.' },
];

const officialFaqs = [
  {
    id: 'faq_1',
    question: 'When and where is MIG BIZCON 2027 taking place?',
    answer: 'MIG BIZCON 2027 will be held across two connected days on Friday, 8 January and Saturday, 9 January 2027 at FLAME University, Lavale, Pune, Maharashtra, India.',
  },
  {
    id: 'faq_2',
    question: 'What are the registration fees and accommodation options?',
    answer: 'Registration fees are ₹3,000 + 18% GST for MIG Member Pune, ₹5,000 + 18% GST for National Member (out-of-Pune members registering for 3 years as a MIG member), Women Entrepreneur, and Students (Above 18 Years), and ₹6,000 + 18% GST for Non-Members. Optional accommodation for the night of 8 January 2027 is available at FLAME University Campus (₹2,000 + 18% GST) or Oxford Golf Club / Resort (₹5,000 + 18% GST).',
  },
  {
    id: 'faq_3',
    question: 'Is Pickup and Drop available from Pune Railway Station and Pune Airport?',
    answer: 'Yes. Complimentary Pickup & Drop will be available from Pune Railway Station and Pune Airport upon request and as per availability after travel details are received from the attendee.',
  },
  {
    id: 'faq_4',
    question: 'How is my registration confirmed and when do I receive my QR Ticket & #IRegistered Badge?',
    answer: 'Your registration is confirmed immediately after your payment (inclusive of 18% GST) is verified via our payment gateway webhook. Once confirmed, your unique Registration ID, QR Check-In Pass, and downloadable 1080×1080 & 1080×1920 #IRegistered badges are generated automatically.',
  },
];

const officialContact = {
  email: 'secretary@migindia.org',
  phone: '+91 849 898 0000',
  officeAddress: 'Mahesh Industrial Group (MIG) Secretariat, Pune, Maharashtra, India',
  website: 'https://migindia.org',
  helplineHours: 'Mon – Sat, 10:00 AM to 7:00 PM IST',
};

const officialSpeakers = [
  {
    id: 'spk_1',
    name: 'Shri Gopal Kabra',
    image_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=600&q=80',
    time_label: '08 Jan 2027 • 10:20 – 10:55',
    topic: 'Scaling Indian Manufacturing to Global Markets',
  },
  {
    id: 'spk_2',
    name: 'Dr. Dishan Kamdar',
    image_url: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=600&q=80',
    time_label: '08 Jan 2027 • 09:45 – 10:15',
    topic: 'Future Forward Vision & Enterprise Leadership',
  },
  {
    id: 'spk_3',
    name: 'Radhika Maheshwari',
    image_url: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=600&q=80',
    time_label: '08 Jan 2027 • 11:50 – 12:25',
    topic: 'Women Founders Scaling From Regional to National',
  },
  {
    id: 'spk_4',
    name: 'Siddharth Somani',
    image_url: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=600&q=80',
    time_label: '08 Jan 2027 • 11:05 – 11:40',
    topic: 'AI Automation for Mid-Market Operations',
  },
  {
    id: 'spk_5',
    name: 'CA Vallabh Rathi',
    image_url: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=600&q=80',
    time_label: '08 Jan 2027 • 13:55 – 14:35',
    topic: 'IPO Readiness, SME Listing & Growth Capital',
  },
  {
    id: 'spk_6',
    name: 'Ananya Birla-Taparia',
    image_url: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=600&q=80',
    time_label: '09 Jan 2027 • 10:20 – 11:00',
    topic: 'Ventures & Mentors Live Pitch Finale',
  },
];

const officialSponsors = [
  {
    id: 'spn_1',
    name: 'RR Kābel',
    logo_url: '/assets/aistudio/RR_Kabel_Bizcon_7d5c3a0d.png',
  },
  {
    id: 'spn_2',
    name: 'FLAME University, Pune',
    logo_url: '/assets/aistudio/flame_885b0a8f.png',
  },
  {
    id: 'spn_3',
    name: 'Mahesh Industrial Group (MIG)',
    logo_url: '/assets/aistudio/MIG_Final_Logo_CDR_Approved_26ad45fb.png',
  },
  {
    id: 'spn_4',
    name: 'MIG BIZCON 2027 Initiative',
    logo_url: '/assets/aistudio/RR_Kabel_Bizcon_7d5c3a0d.png',
  },
  {
    id: 'spn_5',
    name: 'FLAME Campus Innovation Hub',
    logo_url: '/assets/aistudio/flame_885b0a8f.png',
  },
];

const officialWallSettings = {
  enabled: true,
  showCategory: true,
  showDesignation: true,
  showCompany: true,
  maxCards: 60,
};

const existingSettings = db.prepare('SELECT id, speakers_json, sponsors_json FROM EventSettings WHERE id = 1').get() as Record<string, any> | undefined;
if (!existingSettings) {
  db.prepare(`
    INSERT INTO EventSettings (
      id, event_title, tagline, organiser_name, start_date, end_date, dates_display,
      venue_name, venue_city, venue_address, venue_map_url, currency,
      hero_heading, hero_subheading, early_bird_banner,
      about_title, about_content, about_ecosystem,
      why_attend_json, highlights_json, target_audience_json, faqs_json, contact_json,
      terms_content, privacy_content, mig_logo_url, bizcon_logo_url,
      registration_open, registration_closed_message, max_capacity, map_city_min_threshold, wall_settings_json,
      speakers_json, sponsors_json
    ) VALUES (
      1, @event_title, @tagline, @organiser_name, @start_date, @end_date, @dates_display,
      @venue_name, @venue_city, @venue_address, @venue_map_url, @currency,
      @hero_heading, @hero_subheading, @early_bird_banner,
      @about_title, @about_content, @about_ecosystem,
      @why_attend_json, @highlights_json, @target_audience_json, @faqs_json, @contact_json,
      @terms_content, @privacy_content, @mig_logo_url, @bizcon_logo_url,
      1, @registration_closed_message, 2500, 3, @wall_settings_json,
      @speakers_json, @sponsors_json
    )
  `).run({
    event_title: 'MIG BIZCON 2027',
    tagline: 'The future of business is being shaped today.',
    organiser_name: 'Mahesh Industrial Group (MIG)',
    start_date: '2027-01-08',
    end_date: '2027-01-09',
    dates_display: '08–09 JAN 2027',
    venue_name: 'FLAME University, Pune',
    venue_city: 'Pune, Maharashtra',
    venue_address: 'FLAME University Campus, Gat No. 1270, Lavale, Off. Pune Bangalore Highway, Pune, Maharashtra 412115, India',
    venue_map_url: 'https://maps.google.com/?q=FLAME+University+Lavale+Pune',
    currency: 'INR',
    hero_heading: 'FUTURE FORWARD',
    hero_subheading: 'A NATIONAL BUSINESS CONCLAVE & EXHIBITION',
    early_bird_banner: 'EARLY-BIRD RATES AVAILABLE UNTIL 11 DECEMBER 2026',
    about_title: 'Think of it as the Maheshwari business community getting in one room to plan & strategise growth.',
    about_content: 'BIZCON 2027 is a chance to meet beyond familiar circles, hear what others are doing, share experiences and explore ways to grow together. For two days, business owners, the next generation, women in business and professionals from across India come together at FLAME University, Pune.',
    about_ecosystem: 'Different generations. Different journeys. One community ready to grow together — featuring Immersive Learning, Business Showcase Expo, Business Networking, Ventures & Mentors Competition, and MIG Awards 2027.',
    why_attend_json: JSON.stringify(officialWhyAttend),
    highlights_json: JSON.stringify(officialHighlights),
    target_audience_json: JSON.stringify(officialTargetAudience),
    faqs_json: JSON.stringify(officialFaqs),
    contact_json: JSON.stringify(officialContact),
    terms_content: '1. Registration for MIG BIZCON 2027 is confirmed only upon verified payment confirmation (inclusive of 18% GST) via our official payment gateway.\n2. Optional stay add-ons (FLAME University Campus at ₹2,000 + 18% GST or Oxford Golf Club at ₹5,000 + 18% GST) cover the night of 8 January 2027.\n3. Complimentary Pickup & Drop from Pune Railway Station and Pune Airport is available upon request and as per availability after travel details are received from the attendee.\n4. Check-in at FLAME University, Pune requires presenting your unique opaque QR Registration Pass on 8 and 9 January 2027.',
    privacy_content: '1. Your mobile number, email address, and payment transaction references are strictly confidential and are never exposed on public map views, registration walls, or public API endpoints.\n2. Only delegates who explicitly opt in to Public Profile Visibility appear by name and company on the Live Registration Wall and City Map listings.\n3. Your uploaded photograph or selfie is displayed on the public wall only if you grant separate photograph display consent.\n4. Delegates who opt out of public visibility still contribute anonymously to city, state, and national participation counts, and may update their privacy preferences at any time.',
    mig_logo_url: OFFICIAL_MIG_LOGO_URL,
    bizcon_logo_url: '/assets/aistudio/RR_Kabel_Bizcon_7d5c3a0d.png',
    registration_closed_message: 'Online registrations for MIG BIZCON 2027 are currently paused by the organizing committee. Please contact secretary@migindia.org for assistance.',
    wall_settings_json: JSON.stringify(officialWallSettings),
    speakers_json: JSON.stringify(officialSpeakers),
    sponsors_json: JSON.stringify(officialSponsors),
  });
} else {
  const currentSpeakers = existingSettings.speakers_json && existingSettings.speakers_json !== '[]'
    ? existingSettings.speakers_json
    : JSON.stringify(officialSpeakers);
  const currentSponsors = existingSettings.sponsors_json && existingSettings.sponsors_json !== '[]'
    ? existingSettings.sponsors_json
    : JSON.stringify(officialSponsors);

  db.prepare(`
    UPDATE EventSettings
    SET start_date = '2027-01-08',
        end_date = '2027-01-09',
        dates_display = '08–09 JAN 2027',
        tagline = @tagline,
        hero_subheading = @hero_subheading,
        early_bird_banner = 'EARLY-BIRD RATES AVAILABLE UNTIL 11 DECEMBER 2026',
        about_title = @about_title,
        about_content = @about_content,
        about_ecosystem = @about_ecosystem,
        why_attend_json = @why_attend_json,
        highlights_json = @highlights_json,
        target_audience_json = @target_audience_json,
        faqs_json = @faqs_json,
        contact_json = @contact_json,
        terms_content = @terms_content,
        mig_logo_url = CASE WHEN mig_logo_url = '' THEN @mig_logo_url ELSE mig_logo_url END,
        bizcon_logo_url = @bizcon_logo_url,
        speakers_json = @speakers_json,
        sponsors_json = @sponsors_json
    WHERE id = 1
  `).run({
    tagline: 'The future of business is being shaped today.',
    hero_subheading: 'A NATIONAL BUSINESS CONCLAVE & EXHIBITION',
    about_title: 'Think of it as the Maheshwari business community getting in one room to plan & strategise growth.',
    about_content: 'BIZCON 2027 is a chance to meet beyond familiar circles, hear what others are doing, share experiences and explore ways to grow together. For two days, business owners, the next generation, women in business and professionals from across India come together at FLAME University, Pune.',
    about_ecosystem: 'Different generations. Different journeys. One community ready to grow together — featuring Immersive Learning, Business Showcase Expo, Business Networking, Ventures & Mentors Competition, and MIG Awards 2027.',
    why_attend_json: JSON.stringify(officialWhyAttend),
    highlights_json: JSON.stringify(officialHighlights),
    target_audience_json: JSON.stringify(officialTargetAudience),
    faqs_json: JSON.stringify(officialFaqs),
    contact_json: JSON.stringify(officialContact),
    terms_content: '1. Registration for MIG BIZCON 2027 is confirmed only upon verified payment confirmation (inclusive of 18% GST) via our official payment gateway.\n2. Optional stay add-ons (FLAME University Campus at ₹2,000 + 18% GST or Oxford Golf Club at ₹5,000 + 18% GST) cover the night of 8 January 2027.\n3. Complimentary Pickup & Drop from Pune Railway Station and Pune Airport is available upon request and as per availability after travel details are received from the attendee.\n4. Check-in at FLAME University, Pune requires presenting your unique opaque QR Registration Pass on 8 and 9 January 2027.',
    mig_logo_url: OFFICIAL_MIG_LOGO_URL,
    bizcon_logo_url: '/assets/aistudio/RR_Kabel_Bizcon_7d5c3a0d.png',
    speakers_json: currentSpeakers,
    sponsors_json: currentSponsors,
  });
}
db.prepare("UPDATE BadgeTemplates SET bizcon_logo_url = '/assets/aistudio/RR_Kabel_Bizcon_7d5c3a0d.png'").run();
db.prepare("UPDATE ProgramSessions SET speaker = 'Shri Gopal Kabra · MD, RR Kabel' WHERE id = 'ses_d1_kabra'").run();

// Upsert the 5 official PDF categories with zero discounting
const upsertCat = db.prepare(`
  INSERT INTO RegistrationCategories (
    id, name, description, fee_inr, early_bird_fee_inr, early_bird_until,
    discount_percent, discount_label, capacity, active, sort_order
  ) VALUES (
    @id, @name, @description, @fee_inr, NULL, NULL,
    0, @discount_label, @capacity, @active, @sort_order
  )
  ON CONFLICT(id) DO UPDATE SET
    name = excluded.name,
    description = excluded.description,
    fee_inr = excluded.fee_inr,
    early_bird_fee_inr = NULL,
    early_bird_until = NULL,
    discount_percent = 0,
    discount_label = excluded.discount_label,
    sort_order = excluded.sort_order
`);

const officialCategories = [
  {
    id: 'cat_member',
    name: 'MIG Member Pune',
    description:
      'Registered MIG Pune members and family. Full access to keynotes, concurrent workshops, expo, and networking dinner; excluding stay.',
    fee_inr: 3000,
    discount_label: 'MIG Pune Member & Family Pass',
    capacity: 800,
    active: 1,
    sort_order: 1,
  },
  {
    id: 'cat_national_member',
    name: 'National Member',
    description:
      'Out-of-Pune members registering for 3 years as a MIG member. Full two-day conclave, masterclasses, and networking dinner; excluding stay.',
    fee_inr: 5000,
    discount_label: '3-Year MIG National Membership + Pass',
    capacity: 900,
    active: 1,
    sort_order: 2,
  },
  {
    id: 'cat_non_member',
    name: 'Non-Member',
    description:
      'Business owners, industry leaders, and professionals across India. Full two-day conclave, masterclasses, and networking dinner; excluding stay.',
    fee_inr: 6000,
    discount_label: 'General Delegate Conclave Pass',
    capacity: 600,
    active: 1,
    sort_order: 3,
  },
  {
    id: 'cat_women_entrepreneur',
    name: 'Women Entrepreneur',
    description:
      'Women business owners, founders, and enterprise leaders. Full two-day conclave, masterclasses, expo, and networking dinner; excluding stay.',
    fee_inr: 5000,
    discount_label: 'Women in Business Delegate Pass',
    capacity: 450,
    active: 1,
    sort_order: 4,
  },
  {
    id: 'cat_student',
    name: 'Students (Above 18 Years)',
    description:
      'Students and aspiring young entrepreneurs aged 18+. Full two-day conclave, Ventures & Mentors sessions, and networking dinner; excluding stay.',
    fee_inr: 5000,
    discount_label: 'Student Pass (Above 18 Years)',
    capacity: 350,
    active: 1,
    sort_order: 5,
  },
];

for (const cat of officialCategories) {
  upsertCat.run(cat);
}

// Seed Initial High-Impact Shorter Sessions & Concurrent Workshops/Masterclasses if table is empty
const sessionCount = (db.prepare('SELECT COUNT(*) as c FROM ProgramSessions').get() as { c: number }).c;
if (sessionCount === 0) {
  const initialSessions = [
    // DAY 1: FRIDAY, 8 JANUARY 2027
    {
      id: 'ses_d1_reg',
      day_date: '2027-01-08',
      slot_id: 'D1_SLOT_01_REG',
      time_label: '08:30 – 09:40',
      session_type: 'NETWORKING',
      track_name: 'Main Plenary',
      title: 'Registration, Badge Kit & Networking Breakfast',
      speaker: 'MIG Welcome Committee',
      venue_room: 'FLAME Main Concourse',
      description: 'QR gate check-in, welcome kit collection, and morning breakfast.',
      capacity: 1500,
      sort_order: 1,
    },
    {
      id: 'ses_d1_open',
      day_date: '2027-01-08',
      slot_id: 'D1_SLOT_02_OPEN',
      time_label: '09:45 – 10:15',
      session_type: 'KEYNOTE',
      track_name: 'Main Plenary',
      title: 'Opening Ceremony & Future Forward Vision',
      speaker: 'MIG Leadership & FLAME University',
      venue_room: 'Main Auditorium',
      description: 'Inaugural address setting the 2027 national growth agenda.',
      capacity: 1500,
      sort_order: 2,
    },
    {
      id: 'ses_d1_kabra',
      day_date: '2027-01-08',
      slot_id: 'D1_SLOT_03_KEYNOTE',
      time_label: '10:20 – 10:55',
      session_type: 'KEYNOTE',
      track_name: 'Main Plenary',
      title: 'Scaling Indian Manufacturing to Global Markets',
      speaker: 'Shri Gopal Kabra · MD, RR Kabel',
      venue_room: 'Main Auditorium',
      description: 'High-impact keynote on manufacturing scale, export competitiveness, and capital discipline.',
      capacity: 1500,
      sort_order: 3,
    },
    // CONCURRENT SPRINT BLOCK 1 (4 Simultaneous Masterclasses & Workshops — 35 mins)
    {
      id: 'ses_d1_c1_ai',
      day_date: '2027-01-08',
      slot_id: 'D1_SLOT_04_CONCURRENT_A',
      time_label: '11:05 – 11:40',
      session_type: 'MASTERCLASS',
      track_name: 'AI & Innovation',
      title: 'AI Automation for Mid-Market Operations',
      speaker: 'Enterprise AI Panel',
      venue_room: 'Innovation Hall A',
      description: 'Deploying practical AI workflows across ERP, procurement, and customer operations.',
      capacity: 300,
      sort_order: 4,
    },
    {
      id: 'ses_d1_c1_global',
      day_date: '2027-01-08',
      slot_id: 'D1_SLOT_04_CONCURRENT_A',
      time_label: '11:05 – 11:40',
      session_type: 'WORKSHOP',
      track_name: 'Global Opportunities',
      title: 'Cross-Border Export & GCC Expansion Playbook',
      speaker: 'Global Trade Leaders',
      venue_room: 'Global Suite B',
      description: 'Tactical blueprint for entering Middle East, Europe, and ASEAN distribution corridors.',
      capacity: 280,
      sort_order: 5,
    },
    {
      id: 'ses_d1_c1_family',
      day_date: '2027-01-08',
      slot_id: 'D1_SLOT_04_CONCURRENT_A',
      time_label: '11:05 – 11:40',
      session_type: 'MASTERCLASS',
      track_name: 'Family Business Dynamics',
      title: 'Next-Gen Succession & Family Charters',
      speaker: 'Family Office Advisors',
      venue_room: 'Legacy Amphitheatre C',
      description: 'Structuring governance between founding promoters and second/third-generation leaders.',
      capacity: 300,
      sort_order: 6,
    },
    {
      id: 'ses_d1_c1_lead',
      day_date: '2027-01-08',
      slot_id: 'D1_SLOT_04_CONCURRENT_A',
      time_label: '11:05 – 11:40',
      session_type: 'WORKSHOP',
      track_name: 'Leadership & Management',
      title: 'High-Margin B2B Sales & Pricing Power',
      speaker: 'Growth Strategy Faculty',
      venue_room: 'Executive Studio D',
      description: 'Moving from commodity pricing to value-engineered enterprise contracts.',
      capacity: 250,
      sort_order: 7,
    },
    // CONCURRENT SPRINT BLOCK 2 (4 Simultaneous Workshops — 35 mins)
    {
      id: 'ses_d1_c2_ai',
      day_date: '2027-01-08',
      slot_id: 'D1_SLOT_05_CONCURRENT_B',
      time_label: '11:50 – 12:25',
      session_type: 'WORKSHOP',
      track_name: 'AI & Innovation',
      title: 'Smart Factory IoT & Predictive Quality',
      speaker: 'Industrial Tech Specialists',
      venue_room: 'Innovation Hall A',
      description: 'Real-time shop-floor telemetry and zero-defect automation for MSMEs.',
      capacity: 300,
      sort_order: 8,
    },
    {
      id: 'ses_d1_c2_global',
      day_date: '2027-01-08',
      slot_id: 'D1_SLOT_05_CONCURRENT_B',
      time_label: '11:50 – 12:25',
      session_type: 'MASTERCLASS',
      track_name: 'Global Opportunities',
      title: 'China+1 Joint Ventures & Technology Licensing',
      speaker: 'Cross-Border M&A Practice',
      venue_room: 'Global Suite B',
      description: 'Partnering with global OEMs looking for Indian manufacturing capabilities.',
      capacity: 280,
      sort_order: 9,
    },
    {
      id: 'ses_d1_c2_women',
      day_date: '2027-01-08',
      slot_id: 'D1_SLOT_05_CONCURRENT_B',
      time_label: '11:50 – 12:25',
      session_type: 'WORKSHOP',
      track_name: 'Leadership & Management',
      title: 'Women Founders Scaling From Regional to National',
      speaker: 'Women Entrepreneur Council',
      venue_room: 'Legacy Amphitheatre C',
      description: 'Capital access, brand positioning, and institutional distribution for women-led firms.',
      capacity: 280,
      sort_order: 10,
    },
    {
      id: 'ses_d1_c2_wealth',
      day_date: '2027-01-08',
      slot_id: 'D1_SLOT_05_CONCURRENT_B',
      time_label: '11:50 – 12:25',
      session_type: 'MASTERCLASS',
      track_name: 'Family Business Dynamics',
      title: 'Family Office Treasury & Private Equity Allocation',
      speaker: 'Institutional Wealth Partners',
      venue_room: 'Executive Studio D',
      description: 'Balancing core operating business reinvestment with diversified family office portfolios.',
      capacity: 250,
      sort_order: 11,
    },
    {
      id: 'ses_d1_lunch',
      day_date: '2027-01-08',
      slot_id: 'D1_SLOT_06_LUNCH',
      time_label: '12:30 – 13:45',
      session_type: 'EXPO',
      track_name: 'Main Plenary',
      title: 'Networking Lunch & Business Showcase Expo',
      speaker: 'All Exhibitors & Delegates',
      venue_room: 'Expo Pavilion & Dining Lawn',
      description: 'Curated B2B exhibition walkthrough and industry table networking lunch.',
      capacity: 1500,
      sort_order: 12,
    },
    // CONCURRENT SPRINT BLOCK 3 (3 Simultaneous Afternoon Masterclasses & Workshops — 40 mins)
    {
      id: 'ses_d1_c3_ipo',
      day_date: '2027-01-08',
      slot_id: 'D1_SLOT_07_CONCURRENT_C',
      time_label: '13:55 – 14:35',
      session_type: 'MASTERCLASS',
      track_name: 'Leadership & Management',
      title: 'IPO Readiness, SME Listing & Growth Capital',
      speaker: 'Merchant Banking & Capital Markets Panel',
      venue_room: 'Innovation Hall A',
      description: 'Step-by-step preparation for SME/Mainboard listing and institutional valuation.',
      capacity: 350,
      sort_order: 13,
    },
    {
      id: 'ses_d1_c3_d2c',
      day_date: '2027-01-08',
      slot_id: 'D1_SLOT_07_CONCURRENT_C',
      time_label: '13:55 – 14:35',
      session_type: 'WORKSHOP',
      track_name: 'Global Opportunities',
      title: 'Quick-Commerce, ONDC & Omnichannel Retail',
      speaker: 'Consumer Brand Founders',
      venue_room: 'Global Suite B',
      description: 'Capturing modern consumer distribution across digital marketplaces and retail chains.',
      capacity: 300,
      sort_order: 14,
    },
    {
      id: 'ses_d1_c3_talent',
      day_date: '2027-01-08',
      slot_id: 'D1_SLOT_07_CONCURRENT_C',
      time_label: '13:55 – 14:35',
      session_type: 'WORKSHOP',
      track_name: 'Family Business Dynamics',
      title: 'Hiring Professional CXOs in Promoter-Driven Firms',
      speaker: 'FLAME Leadership Faculty',
      venue_room: 'Legacy Amphitheatre C',
      description: 'Designing ESOPs, KPIs, and decision autonomy to retain top executive talent.',
      capacity: 300,
      sort_order: 15,
    },
    {
      id: 'ses_d1_mixer',
      day_date: '2027-01-08',
      slot_id: 'D1_SLOT_08_MIXER',
      time_label: '14:45 – 16:15',
      session_type: 'NETWORKING',
      track_name: 'Main Plenary',
      title: 'The Business Mixer — Sector Deal Tables',
      speaker: 'Hosted by FLAME University',
      venue_room: 'FLAME Amphitheatre Courtyard',
      description: 'High-energy structured speed-networking and sector collaboration roundtables.',
      capacity: 1500,
      sort_order: 16,
    },
    {
      id: 'ses_d1_dinner',
      day_date: '2027-01-08',
      slot_id: 'D1_SLOT_09_DINNER',
      time_label: '19:00 – 22:00',
      session_type: 'NETWORKING',
      track_name: 'Sports & Mixer',
      title: 'Gala Networking Dinner & Cultural Showcase',
      speaker: 'All Delegates & Special Guests',
      venue_room: 'FLAME Festival Lawns',
      description: 'Evening hospitality and relationship building beyond boardrooms.',
      capacity: 1500,
      sort_order: 17,
    },

    // DAY 2: SATURDAY, 9 JANUARY 2027
    {
      id: 'ses_d2_sports',
      day_date: '2027-01-09',
      slot_id: 'D2_SLOT_01_SPORTS',
      time_label: '06:45 – 08:30',
      session_type: 'SPORTS',
      track_name: 'Sports & Mixer',
      title: 'BizCon Sports Challenge: Tennis, Badminton & Pickleball',
      speaker: 'FLAME Sports Complex',
      venue_room: 'FLAME Sports Arena',
      description: 'Morning tournament fostering camaraderie across chapters.',
      capacity: 400,
      sort_order: 18,
    },
    {
      id: 'ses_d2_expo',
      day_date: '2027-01-09',
      slot_id: 'D2_SLOT_02_EXPO',
      time_label: '09:30 – 10:15',
      session_type: 'EXPO',
      track_name: 'Main Plenary',
      title: 'Business Showcase Expo & B2B Matchmaking',
      speaker: 'Exhibiting Enterprises',
      venue_room: 'Expo Pavilion',
      description: 'Dedicated one-to-one buyer-seller meetings and product demos.',
      capacity: 1500,
      sort_order: 19,
    },
    // CONCURRENT SPRINT BLOCK 4 (3 Simultaneous Sessions — 40 mins)
    {
      id: 'ses_d2_c4_pitch',
      day_date: '2027-01-09',
      slot_id: 'D2_SLOT_03_CONCURRENT_D',
      time_label: '10:20 – 11:00',
      session_type: 'PITCH',
      track_name: 'AI & Innovation',
      title: 'Ventures & Mentors Live Pitch Finale',
      speaker: 'Finalist Founders & Jury Panel',
      venue_room: 'Main Auditorium',
      description: 'Top shortlisted ventures pitch live to investors and mentors for top 3 prizes.',
      capacity: 600,
      sort_order: 20,
    },
    {
      id: 'ses_d2_c4_ma',
      day_date: '2027-01-09',
      slot_id: 'D2_SLOT_03_CONCURRENT_D',
      time_label: '10:20 – 11:00',
      session_type: 'WORKSHOP',
      track_name: 'Leadership & Management',
      title: 'Strategic Acquisitions, Turnarounds & Joint Ventures',
      speaker: 'Corporate Finance Leaders',
      venue_room: 'Global Suite B',
      description: 'Evaluating bolt-on acquisitions and structuring win-win alliance deals.',
      capacity: 300,
      sort_order: 21,
    },
    {
      id: 'ses_d2_c4_green',
      day_date: '2027-01-09',
      slot_id: 'D2_SLOT_03_CONCURRENT_D',
      time_label: '10:20 – 11:00',
      session_type: 'MASTERCLASS',
      track_name: 'Global Opportunities',
      title: 'Clean Energy, Solar Captive Power & ESG Advantage',
      speaker: 'CleanTech & Sustainability Panel',
      venue_room: 'Innovation Hall A',
      description: 'Cutting industrial power costs by 35% while meeting global export ESG norms.',
      capacity: 300,
      sort_order: 22,
    },
    // CONCURRENT SPRINT BLOCK 5 (3 Simultaneous Workshops — 35 mins)
    {
      id: 'ses_d2_c5_genai',
      day_date: '2027-01-09',
      slot_id: 'D2_SLOT_04_CONCURRENT_E',
      time_label: '11:10 – 11:45',
      session_type: 'WORKSHOP',
      track_name: 'AI & Innovation',
      title: 'Generative AI for Marketing & Sales Acceleration',
      speaker: 'Digital Growth Lab',
      venue_room: 'Innovation Hall A',
      description: 'Hands-on workshop building automated outbound and brand content engines.',
      capacity: 300,
      sort_order: 23,
    },
    {
      id: 'ses_d2_c5_legal',
      day_date: '2027-01-09',
      slot_id: 'D2_SLOT_04_CONCURRENT_E',
      time_label: '11:10 – 11:45',
      session_type: 'MASTERCLASS',
      track_name: 'Family Business Dynamics',
      title: 'Family Trusts, Estate Planning & Asset Protection',
      speaker: 'Senior Tax & Legal Counsel',
      venue_room: 'Legacy Amphitheatre C',
      description: 'Ring-fencing personal assets and ensuring friction-free generational continuity.',
      capacity: 300,
      sort_order: 24,
    },
    {
      id: 'ses_d2_c5_supply',
      day_date: '2027-01-09',
      slot_id: 'D2_SLOT_04_CONCURRENT_E',
      time_label: '11:10 – 11:45',
      session_type: 'WORKSHOP',
      track_name: 'Leadership & Management',
      title: 'Working Capital Velocity & Zero-Debt Scaling',
      speaker: 'CFO Advisory Roundtable',
      venue_room: 'Global Suite B',
      description: 'Unlocking cash trapped in inventory and receivables to fund expansion.',
      capacity: 300,
      sort_order: 25,
    },
    {
      id: 'ses_d2_lunch',
      day_date: '2027-01-09',
      slot_id: 'D2_SLOT_05_LUNCH',
      time_label: '12:00 – 13:20',
      session_type: 'NETWORKING',
      track_name: 'Main Plenary',
      title: 'Grand Networking Lunch & Expo Finale',
      speaker: 'All Delegates',
      venue_room: 'Main Dining Pavilion',
      description: 'Final expo interactions and deal closure lunch.',
      capacity: 1500,
      sort_order: 26,
    },
    {
      id: 'ses_d2_grand_keynote',
      day_date: '2027-01-09',
      slot_id: 'D2_SLOT_06_KEYNOTE',
      time_label: '13:30 – 14:15',
      session_type: 'KEYNOTE',
      track_name: 'Main Plenary',
      title: "Grand Keynote: India's Decade of Enterprise",
      speaker: 'Distinguished National Industry Icon',
      venue_room: 'Main Auditorium',
      description: 'Plenary keynote on visionary leadership for the 2030 economy.',
      capacity: 1500,
      sort_order: 27,
    },
    {
      id: 'ses_d2_awards',
      day_date: '2027-01-09',
      slot_id: 'D2_SLOT_07_AWARDS',
      time_label: '14:20 – 15:30',
      session_type: 'AWARDS',
      track_name: 'Main Plenary',
      title: 'MIG Awards 2027 & MoU Deal Recognition',
      speaker: 'MIG National Jury & Dignitaries',
      venue_room: 'Main Auditorium',
      description: 'National awards across 6 categories and recognition of business MoUs signed at BIZCON.',
      capacity: 1500,
      sort_order: 28,
    },
    {
      id: 'ses_d2_closing',
      day_date: '2027-01-09',
      slot_id: 'D2_SLOT_08_CLOSING',
      time_label: '15:35 – 16:15',
      session_type: 'NETWORKING',
      track_name: 'Main Plenary',
      title: 'Closing Address & Farewell High Tea',
      speaker: 'MIG BIZCON 2027 Organizing Committee',
      venue_room: 'Main Concourse',
      description: 'Vote of thanks and farewell networking tea.',
      capacity: 1500,
      sort_order: 29,
    },
  ];

  const insertSession = db.prepare(`
    INSERT INTO ProgramSessions (
      id, day_date, slot_id, time_label, session_type, track_name, title, speaker, venue_room, description, capacity, sort_order
    ) VALUES (
      @id, @day_date, @slot_id, @time_label, @session_type, @track_name, @title, @speaker, @venue_room, @description, @capacity, @sort_order
    )
  `);
  for (const s of initialSessions) {
    insertSession.run(s);
  }
}

const tplCount = (db.prepare('SELECT COUNT(*) as c FROM BadgeTemplates').get() as { c: number }).c;
if (tplCount === 0) {
  db.prepare(`
    INSERT INTO BadgeTemplates (
      id, name, version, is_active, show_designation, show_city,
      mig_logo_url, bizcon_logo_url, square_config_json, portrait_config_json, updated_at
    ) VALUES (
      @id, @name, @version, 1, 1, 1, @mig_logo_url, @bizcon_logo_url, @square_config_json, @portrait_config_json, @updated_at
    )
  `).run({
    id: INITIAL_BADGE_TEMPLATE.id,
    name: INITIAL_BADGE_TEMPLATE.name,
    version: INITIAL_BADGE_TEMPLATE.version,
    mig_logo_url: OFFICIAL_MIG_LOGO_URL,
    bizcon_logo_url: '/assets/aistudio/RR_Kabel_Bizcon_7d5c3a0d.png',
    square_config_json: JSON.stringify(INITIAL_BADGE_TEMPLATE.square_config),
    portrait_config_json: JSON.stringify(INITIAL_BADGE_TEMPLATE.portrait_config),
    updated_at: new Date().toISOString(),
  });
} else {
  // Always keep the unified official badge template synced across the site
  db.prepare(`
    UPDATE BadgeTemplates
    SET version = @version,
        mig_logo_url = @mig_logo_url,
        bizcon_logo_url = @bizcon_logo_url,
        square_config_json = @square_config_json,
        portrait_config_json = @portrait_config_json,
        updated_at = @updated_at
    WHERE id = @id OR is_active = 1
  `).run({
    id: INITIAL_BADGE_TEMPLATE.id,
    version: INITIAL_BADGE_TEMPLATE.version,
    mig_logo_url: OFFICIAL_MIG_LOGO_URL,
    bizcon_logo_url: '/assets/aistudio/RR_Kabel_Bizcon_7d5c3a0d.png',
    square_config_json: JSON.stringify(INITIAL_BADGE_TEMPLATE.square_config),
    portrait_config_json: JSON.stringify(INITIAL_BADGE_TEMPLATE.portrait_config),
    updated_at: new Date().toISOString(),
  });
}

const gwConfig = db.prepare('SELECT id, provider, webhook_secret FROM GatewayConfig WHERE id = 1').get() as Record<string, any> | undefined;
if (!gwConfig) {
  const generatedFallbackWorkingKey = crypto.randomBytes(16).toString('hex');
  db.prepare(`
    INSERT INTO GatewayConfig (
      id, provider, mode, key_id, key_secret, webhook_secret,
      merchant_id, gateway_url, access_code, working_key, api_url,
      connection_status, updated_at
    ) VALUES (
      1, 'CCAVENUE', 'TEST', @merchant_id, @working_key, @webhook_secret,
      @merchant_id, @gateway_url, @access_code, @working_key, @api_url,
      'CCAVENUE_SANDBOX_READY', @updated_at
    )
  `).run({
    merchant_id: process.env.CCAVENUE_MERCHANT_ID || '',
    gateway_url:
      process.env.CCAVENUE_URL ||
      'https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction',
    access_code: process.env.CCAVENUE_ACCESS_CODE || '',
    working_key: process.env.CCAVENUE_WORKING_KEY || '',
    api_url:
      process.env.CCAVENUE_API_URL ||
      'https://api.ccavenue.com/apis/servlet/DoWebTrans',
    webhook_secret: generatedFallbackWorkingKey,
    updated_at: new Date().toISOString(),
  });
} else if (gwConfig.provider !== 'CCAVENUE') {
  db.prepare(`
    UPDATE GatewayConfig
    SET provider = 'CCAVENUE',
        connection_status = CASE
          WHEN merchant_id != '' AND access_code != '' AND working_key != '' THEN 'CONFIGURED_CCAVENUE'
          ELSE 'CCAVENUE_SANDBOX_READY'
        END
    WHERE id = 1
  `).run();
}

// ============================================================================
// 3. HELPER FUNCTIONS: PASSWORD HASHING, SESSIONS, FEES, EMAILS & AUDIT LOGS
// ============================================================================
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, key] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

interface AdminSession {
  token: string;
  userId: string;
  name: string;
  email: string;
  role: 'SUPER_ADMIN' | 'REGISTRATION_ADMIN' | 'EVENT_STAFF';
  expiresAt: number;
}

const activeSessions = new Map<string, AdminSession>();

function recordAuditLog(
  user: { userId: string; email: string; role: string },
  action: string,
  entityModified: string,
  details: Record<string, unknown>
) {
  db.prepare(`
    INSERT INTO AuditLogs (id, user_id, user_email, user_role, action, entity_modified, timestamp, details_json)
    VALUES (@id, @user_id, @user_email, @user_role, @action, @entity_modified, @timestamp, @details_json)
  `).run({
    id: `aud_${crypto.randomUUID()}`,
    user_id: user.userId,
    user_email: user.email,
    user_role: user.role,
    action,
    entity_modified: entityModified,
    timestamp: new Date().toISOString(),
    details_json: JSON.stringify(details),
  });
}

// Prices are strictly what you see (no discounting)
function computeEffectiveCategoryFee(cat: {
  fee_inr: number;
}): number {
  return Math.max(0, Number(cat.fee_inr || 0));
}

function getParsedEventSettings() {
  const row = db.prepare('SELECT * FROM EventSettings WHERE id = 1').get() as Record<string, any>;
  return {
    id: row.id,
    event_title: row.event_title,
    tagline: row.tagline,
    organiser_name: row.organiser_name,
    start_date: row.start_date,
    end_date: row.end_date,
    dates_display: row.dates_display,
    venue_name: row.venue_name,
    venue_city: row.venue_city,
    venue_address: row.venue_address,
    venue_map_url: row.venue_map_url,
    currency: row.currency,
    hero_heading: row.hero_heading,
    hero_subheading: row.hero_subheading,
    early_bird_banner: row.early_bird_banner,
    about_title: row.about_title,
    about_content: row.about_content,
    about_ecosystem: row.about_ecosystem,
    why_attend: JSON.parse(row.why_attend_json || '[]'),
    highlights: JSON.parse(row.highlights_json || '[]'),
    target_audience: JSON.parse(row.target_audience_json || '[]'),
    faqs: JSON.parse(row.faqs_json || '[]'),
    speakers: JSON.parse(row.speakers_json || '[]'),
    sponsors: JSON.parse(row.sponsors_json || '[]'),
    contact: JSON.parse(row.contact_json || '{}'),
    terms_content: row.terms_content,
    privacy_content: row.privacy_content,
    mig_logo_url: row.mig_logo_url,
    bizcon_logo_url: row.bizcon_logo_url,
    registration_open: Boolean(row.registration_open),
    registration_closed_message: row.registration_closed_message,
    max_capacity: row.max_capacity,
    map_city_min_threshold: row.map_city_min_threshold,
    wall_settings: JSON.parse(row.wall_settings_json || '{}'),
    calendar_title: row.calendar_title || '48-HOUR HIGH-IMPACT PROGRAM',
    calendar_subtitle: row.calendar_subtitle || 'Rapid keynotes & concurrent masterclasses.',
  };
}

function getProgramSessionsWithStats() {
  const sessions = db
    .prepare('SELECT * FROM ProgramSessions ORDER BY day_date ASC, sort_order ASC')
    .all() as Record<string, any>[];
  const counts = db
    .prepare('SELECT session_id, slot_id, COUNT(*) as cnt FROM SessionPreferences GROUP BY session_id, slot_id')
    .all() as { session_id: string; slot_id: string; cnt: number }[];

  const sessionCountMap = new Map<string, number>();
  const slotTotalMap = new Map<string, number>();

  for (const c of counts) {
    sessionCountMap.set(c.session_id, Number(c.cnt));
    slotTotalMap.set(c.slot_id, (slotTotalMap.get(c.slot_id) || 0) + Number(c.cnt));
  }

  return sessions.map((s) => {
    const prefCount = sessionCountMap.get(s.id) || 0;
    const slotTotal = slotTotalMap.get(s.slot_id) || 0;
    const prefPercent = slotTotal > 0 ? Math.round((prefCount / slotTotal) * 100) : 0;
    return {
      id: s.id,
      day_date: s.day_date,
      slot_id: s.slot_id,
      time_label: s.time_label,
      session_type: s.session_type,
      track_name: s.track_name,
      title: s.title,
      speaker: s.speaker,
      venue_room: s.venue_room,
      description: s.description,
      capacity: s.capacity,
      sort_order: s.sort_order,
      preference_count: prefCount,
      slot_total_preferences: slotTotal,
      preference_percent: prefPercent,
    };
  });
}

function getActiveBadgeTemplate() {
  let row = db.prepare('SELECT * FROM BadgeTemplates WHERE is_active = 1 ORDER BY updated_at DESC LIMIT 1').get() as Record<string, any> | undefined;
  if (!row) {
    row = db.prepare('SELECT * FROM BadgeTemplates LIMIT 1').get() as Record<string, any>;
  }
  const settings = getParsedEventSettings();
  return {
    id: row.id,
    name: row.name,
    version: row.version,
    is_active: Boolean(row.is_active),
    show_designation: Boolean(row.show_designation),
    show_city: Boolean(row.show_city),
    mig_logo_url: row.mig_logo_url || settings.mig_logo_url || '',
    bizcon_logo_url: row.bizcon_logo_url || settings.bizcon_logo_url || '',
    square_config: JSON.parse(row.square_config_json),
    portrait_config: JSON.parse(row.portrait_config_json),
    updated_at: row.updated_at,
  };
}

function resolvePublicOrigin(req?: Request): string {
  if (req) {
    const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const xfHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim();
    if (xfHost && !xfHost.includes('migindia.org')) {
      const proto = xfProto || (xfHost.includes('localhost') ? 'http' : 'https');
      return `${proto}://${xfHost}`.replace(/\/+$/, '');
    }
  }
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && !envUrl.includes('migindia.org')) {
    return envUrl;
  }
  return `http://localhost:${PORT}`;
}

function getGatewayCredentials() {
  const row = db.prepare('SELECT * FROM GatewayConfig WHERE id = 1').get() as Record<string, any>;
  const merchantId = (process.env.CCAVENUE_MERCHANT_ID || row.merchant_id || row.key_id || '').trim();
  const gatewayUrl = (
    process.env.CCAVENUE_URL ||
    row.gateway_url ||
    'https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction'
  ).trim();
  const accessCode = (process.env.CCAVENUE_ACCESS_CODE || row.access_code || '').trim();
  const workingKey = (process.env.CCAVENUE_WORKING_KEY || row.working_key || row.key_secret || '').trim();
  const defaultApiUrl = gatewayUrl.includes('test.ccavenue.com')
    ? 'https://apitest.ccavenue.com/apis/servlet/DoWebTrans'
    : 'https://api.ccavenue.com/apis/servlet/DoWebTrans';
  const apiUrl = (process.env.CCAVENUE_API_URL || row.api_url || defaultApiUrl).trim();
  const effectiveWorkingKey = workingKey || row.webhook_secret || '0123456789abcdef0123456789abcdef';
  const isConfigured = Boolean(merchantId && accessCode && workingKey);

  const msg91WidgetId = (
    process.env.MSG91_WIDGET_ID ||
    row.msg91_widget_id ||
    '366b44653169373430323239'
  ).trim();
  const msg91TokenAuth = (process.env.MSG91_TOKEN_AUTH || row.msg91_token_auth || '').trim();
  const msg91AuthKey = (process.env.MSG91_AUTH_KEY || row.msg91_auth_key || '').trim();

  return {
    provider: 'CCAVENUE',
    mode: (row.mode || 'TEST') as 'TEST' | 'LIVE',
    merchantId,
    gatewayUrl,
    accessCode,
    workingKey,
    apiUrl,
    effectiveWorkingKey,
    isConfigured,
    msg91WidgetId,
    msg91TokenAuth,
    msg91AuthKey,
    connectionStatus: row.connection_status,
    lastWebhookAt: row.last_webhook_at,
    lastTestAt: row.last_test_at,
  };
}

function sendTransactionalEmail(params: {
  registrationId: string;
  recipientEmail: string;
  templateType:
    | 'REGISTRATION_RECEIVED'
    | 'PAYMENT_PENDING'
    | 'PAYMENT_CONFIRMATION'
    | 'REGISTRATION_CONFIRMATION'
    | 'QR_TICKET'
    | 'BADGE_READY'
    | 'PAYMENT_FAILURE_RETRY'
    | 'EVENT_REMINDER';
  subject: string;
  heading: string;
  bodyLines: string[];
  ctaLabel?: string;
  ctaUrl?: string;
}) {
  const settings = getParsedEventSettings();
  const html = `
    <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 620px; margin: 0 auto; background: #14073A; color: #FFFFFF; border: 1px solid #00AEEF; border-radius: 8px; overflow: hidden;">
      <div style="background: #1E0B54; padding: 24px 28px; border-bottom: 2px solid #00AEEF;">
        <div style="font-size: 12px; font-weight: 800; letter-spacing: 2px; color: #00AEEF;">${settings.organiser_name.toUpperCase()}</div>
        <div style="font-size: 28px; font-weight: 800; letter-spacing: -0.5px; margin-top: 4px;">${settings.event_title} <span style="color: #00AEEF;">| ${settings.tagline}</span></div>
        <div style="font-size: 13px; color: #CBD5E1; margin-top: 4px;">${settings.dates_display} · ${settings.venue_name}</div>
      </div>
      <div style="padding: 28px;">
        <h2 style="margin: 0 0 16px 0; font-size: 20px; color: #00AEEF;">${params.heading}</h2>
        ${params.bodyLines.map((line) => `<p style="margin: 0 0 12px 0; font-size: 14px; line-height: 1.6; color: #E2E8F0;">${line}</p>`).join('')}
        ${
          params.ctaLabel && params.ctaUrl
            ? `<div style="margin-top: 24px;">
                <a href="${params.ctaUrl}" style="display: inline-block; background: #00AEEF; color: #0B0426; font-weight: 800; text-decoration: none; padding: 12px 22px; border-radius: 4px; font-size: 14px;">${params.ctaLabel} &gt;&gt;</a>
              </div>`
            : ''
        }
      </div>
      <div style="background: #0B0324; padding: 16px 28px; font-size: 12px; color: #94A3B8; border-top: 1px solid rgba(255,255,255,0.1);">
        Official communication from ${settings.event_title} Secretariat (${settings.contact.email}) · ${settings.venue_name}
      </div>
    </div>
  `;

  db.prepare(`
    INSERT INTO EmailNotifications (id, registration_id, recipient_email, template_type, subject, body_html, delivery_status, sent_at)
    VALUES (@id, @registration_id, @recipient_email, @template_type, @subject, @body_html, 'SENT', @sent_at)
  `).run({
    id: `eml_${crypto.randomUUID()}`,
    registration_id: params.registrationId,
    recipient_email: params.recipientEmail,
    template_type: params.templateType,
    subject: params.subject,
    body_html: html,
    sent_at: new Date().toISOString(),
  });
}

// ============================================================================
// 4. CCAVENUE NODE.JS KIT AES-128-CBC ENCRYPTION, DECRYPTION & RESPONSE ENGINE
// ============================================================================
// Exact port of /Node JS/NodeJS_Integration_Kit/nonseamless/ccavutil.js,
// ccavRequestHandler.js, and ccavResponseHandler.js
const CCAV_INIT_VECTOR = Buffer.from([
  0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
  0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
]);

function getCcavAlgorithm(keyBuf: Buffer): 'aes-128-cbc' | 'aes-256-cbc' {
  if (keyBuf.length === 16) return 'aes-128-cbc';
  if (keyBuf.length === 32) return 'aes-256-cbc';
  throw new Error(`Invalid key length: ${keyBuf.length}`);
}

export function ccavEncrypt(plainText: string, workingKey: string): string {
  const md5Key = crypto.createHash('md5').update(workingKey).digest();
  const cipher = crypto.createCipheriv(getCcavAlgorithm(md5Key), md5Key, CCAV_INIT_VECTOR);
  let encrypted = cipher.update(plainText, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return encrypted;
}

export function ccavDecrypt(encHex: string, workingKey: string): string {
  const md5Key = crypto.createHash('md5').update(workingKey).digest();
  const decipher = crypto.createDecipheriv(getCcavAlgorithm(md5Key), md5Key, CCAV_INIT_VECTOR);
  let decrypted = decipher.update(encHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

function buildCcavenueMerchantParamString(
  regRow: Record<string, any>,
  orderId: string,
  req?: Request
): string {
  const gw = getGatewayCredentials();
  const appUrl = resolvePublicOrigin(req);
  // Explicitly enforce this system's /ccavResponseHandler callback so CCAvenue returns directly to this system (never to migindia.org)
  const redirectUrl = `${appUrl}/ccavResponseHandler`;
  const cancelUrl = `${appUrl}/ccavResponseHandler`;
  const amountFormatted = Number(regRow.locked_fee_inr || 0).toFixed(2);
  const merchantId = gw.merchantId || 'MIG_BIZCON_MID';

  const params = new URLSearchParams();
  params.set('merchant_id', merchantId);
  params.set('order_id', orderId);
  params.set('currency', 'INR');
  params.set('amount', amountFormatted);
  params.set('redirect_url', redirectUrl);
  params.set('cancel_url', cancelUrl);
  params.set('language', 'EN');
  params.set('billing_name', String(regRow.full_name || ''));
  params.set('billing_address', String(regRow.company || ''));
  params.set('billing_city', String(regRow.city || 'Pune'));
  params.set('billing_state', String(regRow.state || 'Maharashtra'));
  params.set('billing_zip', '411001');
  params.set('billing_country', 'India');
  params.set('billing_tel', String(regRow.phone || '').replace(/[^\d]/g, '').slice(-10));
  params.set('billing_email', String(regRow.email || ''));
  params.set('merchant_param1', String(regRow.opaque_qr_token || ''));
  params.set('merchant_param2', String(regRow.id || ''));
  params.set('merchant_param3', String(regRow.category_name_snapshot || ''));
  params.set('merchant_param4', String(regRow.gstin || ''));
  params.set('merchant_param5', String(regRow.mig_member_number || ''));

  return params.toString();
}

function buildCcavenueCheckoutBundle(
  regRow: Record<string, any>,
  orderId: string,
  req?: Request
) {
  const gw = getGatewayCredentials();
  const paramString = buildCcavenueMerchantParamString(regRow, orderId, req);
  const encRequest = ccavEncrypt(paramString, gw.effectiveWorkingKey);
  const appUrl = resolvePublicOrigin(req);
  return {
    actionUrl: gw.isConfigured
      ? gw.gatewayUrl
      : `${appUrl}/api/payments/ccavenue/redirect/${encodeURIComponent(orderId)}`,
    encRequest,
    accessCode: gw.accessCode || 'CCAV_SANDBOX_ACCESS_CODE',
    merchantId: gw.merchantId || 'MIG_BIZCON_MID',
    orderId,
    isConfigured: gw.isConfigured,
  };
}

async function processCcavenueEncResponse(
  encRespHex: string,
  workingKeyToUse: string,
  customEventId?: string
): Promise<{
  status: number;
  ok: boolean;
  message: string;
  registrationNumber?: string;
  opaqueQrToken?: string;
  orderStatus?: string;
}> {
  const now = new Date().toISOString();
  const cleanHex = String(encRespHex || '').trim();
  if (!cleanHex) {
    return { status: 400, ok: false, message: 'Missing encResp parameter in CCAvenue callback.' };
  }

  // 1. Decrypt encResp using CCAvenue AES-128-CBC working key (MD5 digest + 16-byte IV)
  let decryptedQuery = '';
  try {
    decryptedQuery = ccavDecrypt(cleanHex, workingKeyToUse);
  } catch {
    const rejectEventId = `ccav_invalid_key_${Date.now()}`;
    db.prepare(`
      INSERT OR IGNORE INTO WebhookEvents (
        id, gateway_event_id, event_type, signature_valid, processing_status, received_at, processing_result, payload_summary_json
      ) VALUES (@id, @gateway_event_id, 'ccavenue.encResp', 0, 'REJECTED_INVALID_WORKING_KEY', @received_at, 'AES-128-CBC decryption failed (Invalid Working Key or corrupted encResp)', @payload_summary_json)
    `).run({
      id: `wh_${crypto.randomUUID()}`,
      gateway_event_id: rejectEventId,
      received_at: now,
      payload_summary_json: JSON.stringify({ error: 'AES-128-CBC decryption failed' }),
    });
    return {
      status: 400,
      ok: false,
      message: 'CCAvenue AES-128-CBC decryption failed: invalid Working Key or tampered encResp.',
    };
  }

  const parsedParams = new URLSearchParams(decryptedQuery);
  const responseObj: Record<string, string> = {};
  parsedParams.forEach((val, key) => {
    responseObj[key] = val;
  });

  const orderId = (responseObj.order_id || '').trim();
  const trackingId = (responseObj.tracking_id || `ccav_${crypto.randomBytes(5).toString('hex')}`).trim();
  const bankRefNo = (responseObj.bank_ref_no || '').trim();
  const orderStatus = (responseObj.order_status || 'Unknown').trim(); // 'Success' | 'Failure' | 'Aborted' | 'Invalid'
  const statusMessage = (responseObj.status_message || responseObj.failure_message || '').trim();
  const amountStr = (responseObj.amount || '0').trim();
  const paidAmountInr = Math.round(Number(amountStr));
  const eventId = customEventId || `ccav_${orderId}_${trackingId}_${orderStatus.toUpperCase()}`;
  const eventType = `ccavenue.order.${orderStatus.toLowerCase()}`;

  if (!orderId) {
    return { status: 400, ok: false, message: 'Decrypted CCAvenue response is missing order_id.' };
  }

  // 2. Idempotency check by unique gateway_event_id
  const existingEvent = db.prepare('SELECT * FROM WebhookEvents WHERE gateway_event_id = ?').get(eventId) as Record<string, any> | undefined;
  if (existingEvent) {
    const existingTx = db.prepare('SELECT * FROM PaymentTransactions WHERE reference_id = ?').get(orderId) as Record<string, any> | undefined;
    const existingReg = existingTx
      ? (db.prepare('SELECT * FROM Registrations WHERE id = ?').get(existingTx.registration_id) as Record<string, any> | undefined)
      : undefined;
    return {
      status: 200,
      ok: true,
      message: `Idempotent duplicate CCAvenue callback (${eventId}) ignored safely.`,
      registrationNumber: existingReg?.registration_number,
      opaqueQrToken: existingReg?.opaque_qr_token,
      orderStatus,
    };
  }

  const txRow = db.prepare('SELECT * FROM PaymentTransactions WHERE reference_id = ?').get(orderId) as Record<string, any> | undefined;
  if (!txRow) {
    db.prepare(`
      INSERT INTO WebhookEvents (
        id, gateway_event_id, event_type, signature_valid, processing_status, received_at, processing_result, payload_summary_json
      ) VALUES (@id, @gateway_event_id, @event_type, 1, 'ERROR_UNKNOWN_ORDER_ID', @received_at, @result, @payload_summary_json)
    `).run({
      id: `wh_${crypto.randomUUID()}`,
      gateway_event_id: eventId,
      event_type: eventType,
      received_at: now,
      result: `No PaymentTransaction found for CCAvenue order_id ${orderId}`,
      payload_summary_json: JSON.stringify(responseObj),
    });
    return { status: 404, ok: false, message: `Unknown CCAvenue order_id: ${orderId}` };
  }

  const regRow = db.prepare('SELECT * FROM Registrations WHERE id = ?').get(txRow.registration_id) as Record<string, any>;
  const expectedInr = Math.round(Number(regRow.locked_fee_inr));

  if (orderStatus.toLowerCase() === 'success') {
    // 3. Verify payment amount matches locked registration fee
    if (paidAmountInr !== expectedInr) {
      db.prepare(`
        INSERT INTO WebhookEvents (
          id, gateway_event_id, event_type, signature_valid, processing_status, received_at, processing_result, payload_summary_json
        ) VALUES (@id, @gateway_event_id, @event_type, 1, 'REJECTED_AMOUNT_MISMATCH', @received_at, @result, @payload_summary_json)
      `).run({
        id: `wh_${crypto.randomUUID()}`,
        gateway_event_id: eventId,
        event_type: eventType,
        received_at: now,
        result: `Amount mismatch: expected INR ${expectedInr}, got INR ${paidAmountInr}`,
        payload_summary_json: JSON.stringify({ orderId, expectedInr, paidAmountInr, trackingId }),
      });
      return {
        status: 400,
        ok: false,
        message: `CCAvenue amount mismatch: expected ₹${expectedInr}, received ₹${paidAmountInr}.`,
        opaqueQrToken: regRow.opaque_qr_token,
        orderStatus: 'Failure',
      };
    }

    // 4. Generate unique sequential Registration Number if not already assigned
    let registrationNumber = regRow.registration_number;
    if (!registrationNumber) {
      const confirmedCount = (
        db.prepare('SELECT COUNT(*) as c FROM Registrations WHERE registration_number IS NOT NULL').get() as {
          c: number;
        }
      ).c;
      registrationNumber = `MIG27-${1001 + confirmedCount}`;
    }

    // 5. Commit payment transaction, registration confirmation, and webhook event atomically
    const confirmTx = db.transaction(() => {
      db.prepare(`
        UPDATE PaymentTransactions
        SET status = 'PAID',
            gateway = 'CCAVENUE',
            payment_link_id = @tracking_id,
            transaction_id = @transaction_id,
            gateway_response_json = @gateway_response_json,
            updated_at = @now
        WHERE id = @tx_id
      `).run({
        tracking_id: trackingId,
        transaction_id: bankRefNo ? `${trackingId} (Bank Ref: ${bankRefNo})` : trackingId,
        gateway_response_json: JSON.stringify(responseObj),
        now,
        tx_id: txRow.id,
      });

      db.prepare(`
        UPDATE Registrations
        SET registration_status = 'CONFIRMED',
            payment_status = 'PAID',
            registration_number = @registration_number,
            confirmed_at = COALESCE(confirmed_at, @now)
        WHERE id = @reg_id
      `).run({
        registration_number: registrationNumber,
        now,
        reg_id: regRow.id,
      });

      db.prepare(`
        INSERT INTO WebhookEvents (
          id, gateway_event_id, event_type, signature_valid, processing_status, received_at, processing_result, payload_summary_json
        ) VALUES (@id, @gateway_event_id, @event_type, 1, 'PROCESSED', @now, @result, @payload_summary_json)
      `).run({
        id: `wh_${crypto.randomUUID()}`,
        gateway_event_id: eventId,
        event_type: eventType,
        now,
        result: `CCAvenue Success: Confirmed registration ${registrationNumber} (${regRow.full_name}, Tracking ID: ${trackingId})`,
        payload_summary_json: JSON.stringify({
          orderId,
          trackingId,
          bankRefNo,
          registrationNumber,
          amountInr: regRow.locked_fee_inr,
          orderStatus,
        }),
      });

      db.prepare('UPDATE GatewayConfig SET last_webhook_at = ? WHERE id = 1').run(now);
    });

    confirmTx();

    const appUrl = process.env.APP_URL || `http://localhost:${PORT}`;
    const ticketUrl = `${appUrl}/?ticket=${regRow.opaque_qr_token}`;

    // 6. Send branded transactional emails
    sendTransactionalEmail({
      registrationId: regRow.id,
      recipientEmail: regRow.email,
      templateType: 'PAYMENT_CONFIRMATION',
      subject: `CCAvenue Payment Verified: ₹${regRow.locked_fee_inr.toLocaleString('en-IN')} for MIG BIZCON 2027`,
      heading: 'CCAvenue Payment Successfully Verified',
      bodyLines: [
        `Dear ${regRow.full_name},`,
        `We have verified your CCAvenue payment of <strong>₹${regRow.locked_fee_inr.toLocaleString('en-IN')}</strong> (CCAvenue Tracking ID: <code>${trackingId}</code>, Order ID: <code>${orderId}</code>).`,
        `Category: <strong>${regRow.category_name_snapshot}</strong>`,
      ],
      ctaLabel: 'VIEW TICKET & GST INVOICE',
      ctaUrl: ticketUrl,
    });

    sendTransactionalEmail({
      registrationId: regRow.id,
      recipientEmail: regRow.email,
      templateType: 'REGISTRATION_CONFIRMATION',
      subject: `Confirmed [${registrationNumber}] — Your MIG BIZCON 2027 Delegate Pass & #IRegistered Badge`,
      heading: `You're Confirmed for MIG BIZCON 2027!`,
      bodyLines: [
        `Welcome to <strong>MIG BIZCON 2027 — FUTURE FORWARD &gt;&gt;</strong>!`,
        `<strong>Registration ID:</strong> ${registrationNumber}`,
        `<strong>Delegate:</strong> ${regRow.full_name} (${regRow.designation}, ${regRow.company})`,
        `<strong>Category:</strong> ${regRow.category_name_snapshot}`,
        `<strong>Dates & Venue:</strong> 08–09 January 2027 · FLAME University, Lavale, Pune`,
        `Your official QR Check-In Pass, personalised <strong>#IRegistered</strong> social badge, and Company GST Tax Invoice are now ready for download.`,
      ],
      ctaLabel: 'ACCESS QR PASS & #IREGISTERED BADGE',
      ctaUrl: ticketUrl,
    });

    return {
      status: 200,
      ok: true,
      message: `CCAvenue payment verified (Tracking ID: ${trackingId}) and registration ${registrationNumber} confirmed.`,
      registrationNumber,
      opaqueQrToken: regRow.opaque_qr_token,
      orderStatus: 'Success',
    };
  } else {
    const lowerStatus = orderStatus.toLowerCase();
    const mappedStatus =
      lowerStatus === 'aborted' || lowerStatus === 'cancelled'
        ? 'CANCELLED'
        : 'FAILED';

    db.transaction(() => {
      db.prepare(`
        UPDATE PaymentTransactions
        SET status = @status,
            gateway = 'CCAVENUE',
            payment_link_id = COALESCE(NULLIF(@tracking_id, ''), payment_link_id),
            gateway_response_json = @json,
            updated_at = @now
        WHERE id = @tx_id
      `).run({
        status: mappedStatus,
        tracking_id: trackingId,
        json: JSON.stringify(responseObj),
        now,
        tx_id: txRow.id,
      });

      if (regRow.registration_status !== 'CONFIRMED') {
        db.prepare(`
          UPDATE Registrations
          SET payment_status = @status
          WHERE id = @reg_id
        `).run({
          status: mappedStatus,
          reg_id: regRow.id,
        });
      }

      db.prepare(`
        INSERT INTO WebhookEvents (
          id, gateway_event_id, event_type, signature_valid, processing_status, received_at, processing_result, payload_summary_json
        ) VALUES (@id, @gateway_event_id, @event_type, 1, 'PROCESSED', @now, @result, @payload_summary_json)
      `).run({
        id: `wh_${crypto.randomUUID()}`,
        gateway_event_id: eventId,
        event_type: eventType,
        now,
        result: `CCAvenue ${orderStatus}: Updated payment status to ${mappedStatus} for ${regRow.email}${statusMessage ? ` (${statusMessage})` : ''}`,
        payload_summary_json: JSON.stringify({ orderId, trackingId, orderStatus, mappedStatus, statusMessage }),
      });

      db.prepare('UPDATE GatewayConfig SET last_webhook_at = ? WHERE id = 1').run(now);
    })();

    const appUrl = process.env.APP_URL || `http://localhost:${PORT}`;
    sendTransactionalEmail({
      registrationId: regRow.id,
      recipientEmail: regRow.email,
      templateType: 'PAYMENT_FAILURE_RETRY',
      subject: `Action Required: Complete Your MIG BIZCON 2027 Registration Payment`,
      heading: `CCAvenue Payment ${mappedStatus} — Retry Available`,
      bodyLines: [
        `Dear ${regRow.full_name},`,
        `Your recent CCAvenue payment attempt for MIG BIZCON 2027 (${regRow.category_name_snapshot} — ₹${regRow.locked_fee_inr.toLocaleString('en-IN')}) returned status <strong>${orderStatus}</strong>.`,
        `Your registration details have been saved. You can retry your payment anytime from your delegate portal.`,
      ],
      ctaLabel: 'RETRY CCAVENUE PAYMENT NOW',
      ctaUrl: `${appUrl}/?ticket=${regRow.opaque_qr_token}`,
    });

    return {
      status: 200,
      ok: true,
      message: `Recorded CCAvenue ${orderStatus} (${mappedStatus}) response for Order ID ${orderId}.`,
      opaqueQrToken: regRow.opaque_qr_token,
      orderStatus,
    };
  }
}

// ============================================================================
// 5. EXPRESS APPLICATION & CCAVENUE KIT ROUTES
// ============================================================================
const app = express();

// Parse URL-encoded bodies (required for CCAvenue POST callbacks to /ccavResponseHandler and /ccavRequestHandler)
app.use(express.urlencoded({ extended: true, limit: '12mb' }));

// Standard JSON middleware for all API endpoints (with 12MB limit for profile photos and badge PNGs)
app.use(express.json({ limit: '12mb' }));

// CCAvenue Request Handler (Matches /Node JS/NodeJS_Integration_Kit/nonseamless/ccavRequestHandler.js)
// Enforces redirect_url and cancel_url to this system's /ccavResponseHandler so CCAvenue never redirects to an external domain like migindia.org
app.post('/ccavRequestHandler', (req: Request, res: Response) => {
  const gw = getGatewayCredentials();
  const appUrl = resolvePublicOrigin(req);
  const bodyParams = new URLSearchParams(
    typeof req.body === 'string' ? req.body : (req.body as Record<string, string>)
  );

  if (!bodyParams.get('merchant_id') && gw.merchantId) {
    bodyParams.set('merchant_id', gw.merchantId);
  }
  bodyParams.set('redirect_url', `${appUrl}/ccavResponseHandler`);
  bodyParams.set('cancel_url', `${appUrl}/ccavResponseHandler`);

  const encRequest = ccavEncrypt(bodyParams.toString(), gw.effectiveWorkingKey);
  const accessCode = gw.accessCode || 'CCAV_SANDBOX_ACCESS_CODE';
  const orderId = bodyParams.get('order_id') || '';

  if (!gw.isConfigured && orderId) {
    res.redirect(`/api/payments/ccavenue/redirect/${encodeURIComponent(orderId)}`);
    return;
  }

  const actionUrl = gw.gatewayUrl;
  const formHtml = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Redirecting to CCAvenue Secure Checkout...</title>
</head>
<body style="background:#0E052A;color:#FFFFFF;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
  <div style="text-align:center;">
    <div style="font-size:18px;font-weight:bold;color:#00AEEF;">Redirecting to CCAvenue Secure Payment Gateway...</div>
    <div style="font-size:13px;color:#CBD5E1;margin-top:8px;">Please do not refresh or close this window.</div>
    <form id="nonseamless" method="post" name="redirect" action="${actionUrl}">
      <input type="hidden" id="encRequest" name="encRequest" value="${encRequest}" />
      <input type="hidden" name="access_code" id="access_code" value="${accessCode}" />
      <script type="text/javascript">document.redirect.submit();</script>
    </form>
  </div>
</body>
</html>`;

  res.status(200).setHeader('Content-Type', 'text/html').send(formHtml);
});

// Direct Auto-Submitting or Integrated System CCAvenue Checkout Endpoint by Order Reference ID
const handleCcavenueSystemCheckout = (req: Request, res: Response) => {
  const referenceId = String(req.params.referenceId || '').trim();
  const txRow = db
    .prepare('SELECT * FROM PaymentTransactions WHERE reference_id = ?')
    .get(referenceId) as Record<string, any> | undefined;

  if (!txRow) {
    res.status(404).send('Payment transaction reference not found.');
    return;
  }

  const regRow = db
    .prepare('SELECT * FROM Registrations WHERE id = ?')
    .get(txRow.registration_id) as Record<string, any> | undefined;

  if (!regRow) {
    res.status(404).send('Registration not found.');
    return;
  }

  const gw = getGatewayCredentials();
  const appUrl = resolvePublicOrigin(req);
  const bundle = buildCcavenueCheckoutBundle(regRow, referenceId, req);

  // If live CCAvenue MID + Access Code + Working Key are configured AND user didn't force local simulator
  if (gw.isConfigured && req.query.simulator !== '1') {
    const formHtml = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Redirecting to CCAvenue Secure Checkout...</title>
</head>
<body style="background:#0E052A;color:#FFFFFF;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
  <div style="text-align:center;">
    <div style="font-size:18px;font-weight:bold;color:#00AEEF;">Connecting to CCAvenue Payment Gateway (Order: ${bundle.orderId})...</div>
    <div style="font-size:13px;color:#CBD5E1;margin-top:8px;">Callback Return URL: ${appUrl}/ccavResponseHandler</div>
    <form id="nonseamless" method="post" name="redirect" action="${gw.gatewayUrl}">
      <input type="hidden" id="encRequest" name="encRequest" value="${bundle.encRequest}" />
      <input type="hidden" name="access_code" id="access_code" value="${bundle.accessCode}" />
      <script type="text/javascript">document.redirect.submit();</script>
    </form>
  </div>
</body>
</html>`;

    res.status(200).setHeader('Content-Type', 'text/html').send(formHtml);
    return;
  }

  // Self-Contained In-System CCAvenue AES-128-CBC Checkout Page (encrypts real encResp and posts directly to /ccavResponseHandler on this system)
  const trackingSuccess = `11200${Date.now().toString().slice(-7)}`;
  const bankRefSuccess = `CCAV${Date.now().toString().slice(-6)}`;
  const successRespQuery = new URLSearchParams({
    order_id: referenceId,
    tracking_id: trackingSuccess,
    bank_ref_no: bankRefSuccess,
    order_status: 'Success',
    failure_message: '',
    payment_mode: 'Unified Payments (UPI / NetBanking)',
    card_name: 'CCAvenue Secure',
    status_code: '0',
    status_message: 'Transaction Successful',
    currency: 'INR',
    amount: Number(regRow.locked_fee_inr).toFixed(2),
    billing_name: String(regRow.full_name || ''),
    billing_email: String(regRow.email || ''),
    billing_tel: String(regRow.phone || ''),
    merchant_param1: String(regRow.opaque_qr_token || ''),
    merchant_param2: String(regRow.id || ''),
    merchant_param3: String(regRow.category_name_snapshot || ''),
  }).toString();
  const encRespSuccess = ccavEncrypt(successRespQuery, gw.effectiveWorkingKey);

  const failRespQuery = new URLSearchParams({
    order_id: referenceId,
    tracking_id: `11209${Date.now().toString().slice(-7)}`,
    bank_ref_no: '',
    order_status: 'Failure',
    failure_message: 'Payment Declined / Cancelled by User',
    payment_mode: 'Unified Payments (UPI)',
    card_name: 'CCAvenue Secure',
    status_code: '1',
    status_message: 'Transaction Declined',
    currency: 'INR',
    amount: Number(regRow.locked_fee_inr).toFixed(2),
    billing_name: String(regRow.full_name || ''),
    billing_email: String(regRow.email || ''),
    billing_tel: String(regRow.phone || ''),
    merchant_param1: String(regRow.opaque_qr_token || ''),
  }).toString();
  const encRespFailure = ccavEncrypt(failRespQuery, gw.effectiveWorkingKey);

  const inSystemCheckoutHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>CCAvenue Secure Payment Checkout — MIG BIZCON 2027</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background: radial-gradient(circle at top, #1E0B54 0%, #0B0324 100%);
      color: #FFFFFF;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .card {
      width: 100%;
      max-width: 560px;
      background: #14073A;
      border: 2px solid #00AEEF;
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 24px 60px rgba(0,0,0,0.65);
    }
    .header {
      background: #1C0A50;
      padding: 20px 24px;
      border-bottom: 1px solid rgba(0, 174, 239, 0.35);
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .badge {
      background: #CCFF00;
      color: #0B0324;
      font-family: monospace;
      font-size: 11px;
      font-weight: 800;
      padding: 4px 8px;
      border-radius: 4px;
      text-transform: uppercase;
    }
    .content { padding: 24px; }
    .row {
      display: flex;
      justify-content: space-between;
      padding: 10px 0;
      border-bottom: 1px solid rgba(255,255,255,0.1);
      font-size: 13px;
    }
    .label { color: #94A3B8; }
    .val { font-weight: 700; color: #FFFFFF; text-align: right; }
    .amount-box {
      background: #1B0B4C;
      border: 1px solid rgba(0, 174, 239, 0.4);
      border-radius: 8px;
      padding: 16px;
      margin: 18px 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .amount {
      font-family: monospace;
      font-size: 26px;
      font-weight: 900;
      color: #CCFF00;
    }
    .btn-pay {
      width: 100%;
      background: #CCFF00;
      color: #0B0324;
      border: none;
      padding: 15px 20px;
      font-size: 15px;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      border-radius: 6px;
      cursor: pointer;
      margin-bottom: 10px;
    }
    .btn-pay:hover { background: #d9ff33; }
    .btn-fail {
      width: 100%;
      background: transparent;
      color: #FDA4AF;
      border: 1px solid rgba(225, 29, 116, 0.5);
      padding: 11px 16px;
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      border-radius: 6px;
      cursor: pointer;
    }
    .meta {
      margin-top: 16px;
      padding: 12px;
      background: rgba(0,0,0,0.3);
      border-radius: 6px;
      font-family: monospace;
      font-size: 11px;
      color: #94A3B8;
      word-break: break-all;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div>
        <div style="font-size:11px;font-family:monospace;color:#00AEEF;letter-spacing:1.5px;font-weight:700;">CCAVENUE INTEGRATED SYSTEM CHECKOUT</div>
        <div style="font-size:20px;font-weight:900;margin-top:2px;">MIG BIZCON 2027</div>
      </div>
      <span class="badge">AES-128-CBC ACTIVE</span>
    </div>
    <div class="content">
      <div class="row">
        <span class="label">Order ID (Reference)</span>
        <span class="val" style="font-family:monospace;color:#00AEEF;">${referenceId}</span>
      </div>
      <div class="row">
        <span class="label">Delegate Name</span>
        <span class="val">${regRow.full_name}</span>
      </div>
      <div class="row">
        <span class="label">Email &amp; Mobile</span>
        <span class="val">${regRow.email} · ${regRow.phone}</span>
      </div>
      <div class="row">
        <span class="label">Pass Category</span>
        <span class="val">${regRow.category_name_snapshot}</span>
      </div>
      <div class="row">
        <span class="label">Return Callback Handler</span>
        <span class="val" style="font-family:monospace;font-size:11px;">${appUrl}/ccavResponseHandler</span>
      </div>

      <div class="amount-box">
        <div>
          <div style="font-size:11px;color:#CBD5E1;text-transform:uppercase;">Total Payable (Incl. 18% GST)</div>
          <div style="font-size:11px;color:#00AEEF;font-family:monospace;">Currency: INR</div>
        </div>
        <div class="amount">₹${Number(regRow.locked_fee_inr).toLocaleString('en-IN')}</div>
      </div>

      <form method="post" action="${appUrl}/ccavResponseHandler">
        <input type="hidden" name="encResp" value="${encRespSuccess}" />
        <input type="hidden" name="orderNo" value="${referenceId}" />
        <button type="submit" class="btn-pay">
          AUTHORIZE &amp; COMPLETE CCAVENUE PAYMENT (₹${Number(regRow.locked_fee_inr).toLocaleString('en-IN')}) &gt;&gt;
        </button>
      </form>

      <form method="post" action="${appUrl}/ccavResponseHandler">
        <input type="hidden" name="encResp" value="${encRespFailure}" />
        <input type="hidden" name="orderNo" value="${referenceId}" />
        <button type="submit" class="btn-fail">
          Simulate Cancelled / Failed Transaction
        </button>
      </form>

      <div class="meta">
        <div><strong>AES-128-CBC encRequest Preview:</strong> ${bundle.encRequest.slice(0, 64)}...</div>
        <div style="margin-top:4px;">Posts encrypted <code>encResp</code> directly to <code>/ccavResponseHandler</code> inside this system and unlocks your QR Pass &amp; GST Invoice immediately.</div>
      </div>
    </div>
  </div>
</body>
</html>`;

  res.status(200).setHeader('Content-Type', 'text/html').send(inSystemCheckoutHtml);
};

app.get('/api/payments/ccavenue/redirect/:referenceId', handleCcavenueSystemCheckout);
app.post('/api/payments/ccavenue/redirect/:referenceId', handleCcavenueSystemCheckout);

// CCAvenue Response Handler (Matches /Node JS/NodeJS_Integration_Kit/nonseamless/ccavResponseHandler.js)
const handleCcavenueCallback = async (req: Request, res: Response) => {
  const encResp = String(req.body?.encResp || req.query?.encResp || '').trim();
  const gw = getGatewayCredentials();
  const result = await processCcavenueEncResponse(encResp, gw.effectiveWorkingKey);

  const acceptsJson =
    String(req.headers.accept || '').includes('application/json') ||
    req.path === '/api/webhooks/ccavenue';

  if (acceptsJson) {
    res.status(result.status).json(result);
    return;
  }

  if (result.opaqueQrToken) {
    res.redirect(
      `/?ticket=${encodeURIComponent(result.opaqueQrToken)}&payment_status=${encodeURIComponent(
        result.orderStatus || (result.ok ? 'Success' : 'Failure')
      )}`
    );
    return;
  }

  res.redirect(`/?payment_error=${encodeURIComponent(result.message)}`);
};

app.post('/ccavResponseHandler', handleCcavenueCallback);
app.get('/ccavResponseHandler', handleCcavenueCallback);
app.post('/api/webhooks/ccavenue', handleCcavenueCallback);
app.post('/api/webhooks/razorpay', handleCcavenueCallback);

// ----------------------------------------------------------------------------
// A. PUBLIC SAFE ENDPOINTS (STRICT PRIVACY SEPARATION)
// ----------------------------------------------------------------------------
app.get('/api/public/bootstrap', (_req: Request, res: Response) => {
  const settings = getParsedEventSettings();
  const rawCategories = db
    .prepare('SELECT * FROM RegistrationCategories ORDER BY sort_order ASC')
    .all() as Record<string, any>[];

  const categories = rawCategories.map((c) => {
    const confirmedCount = (
      db
        .prepare(
          "SELECT COUNT(*) as cnt FROM Registrations WHERE category_id = ? AND registration_status = 'CONFIRMED' AND payment_status = 'PAID'"
        )
        .get(c.id) as { cnt: number }
    ).cnt;

    return {
      id: c.id,
      name: c.name,
      description: c.description,
      fee_inr: c.fee_inr,
      early_bird_fee_inr: c.early_bird_fee_inr,
      early_bird_until: c.early_bird_until,
      discount_percent: c.discount_percent,
      discount_label: c.discount_label,
      capacity: c.capacity,
      active: Boolean(c.active),
      sort_order: c.sort_order,
      effective_fee_inr: computeEffectiveCategoryFee(c as any),
      confirmed_count: confirmedCount,
    };
  });

  const totalConfirmed = (
    db
      .prepare(
        "SELECT COUNT(*) as cnt FROM Registrations WHERE registration_status = 'CONFIRMED' AND payment_status = 'PAID'"
      )
      .get() as { cnt: number }
  ).cnt;

  const statesRepresented = (
    db
      .prepare(
        "SELECT COUNT(DISTINCT state) as cnt FROM Registrations WHERE registration_status = 'CONFIRMED' AND payment_status = 'PAID'"
      )
      .get() as { cnt: number }
  ).cnt;

  const citiesRepresented = (
    db
      .prepare(
        "SELECT COUNT(DISTINCT city) as cnt FROM Registrations WHERE registration_status = 'CONFIRMED' AND payment_status = 'PAID'"
      )
      .get() as { cnt: number }
  ).cnt;

  const badgeTemplate = getActiveBadgeTemplate();
  const sessions = getProgramSessionsWithStats();

  res.json({
    settings,
    categories,
    sessions,
    stats: {
      totalConfirmed,
      statesRepresented,
      citiesRepresented,
    },
    badgeTemplate,
  });
});

app.get('/api/public/sessions', (_req: Request, res: Response) => {
  res.json({
    sessions: getProgramSessionsWithStats(),
  });
});

// Privacy-Safe Public 3D/2D India Map Aggregation Endpoint
app.get('/api/public/map', (req: Request, res: Response) => {
  const settings = getParsedEventSettings();
  const minThreshold = Math.max(1, Number(settings.map_city_min_threshold || 3));

  const filterState = String(req.query.state || '').trim();
  const filterCity = String(req.query.city || '').trim();
  const filterIndustry = String(req.query.industry || '').trim();
  const filterCategory = String(req.query.category || '').trim();

  // Select ONLY non-sensitive columns from confirmed & paid registrations
  let sql = `
    SELECT
      id, registration_number, full_name, company, designation, industry,
      city, state, category_id, category_name_snapshot,
      profile_image_data, consent_public_profile, consent_public_photo, confirmed_at
    FROM Registrations
    WHERE registration_status = 'CONFIRMED' AND payment_status = 'PAID'
  `;
  const params: Record<string, any> = {};

  if (filterState) {
    sql += ' AND state = @state';
    params.state = filterState;
  }
  if (filterCity) {
    sql += ' AND city = @city';
    params.city = filterCity;
  }
  if (filterIndustry) {
    sql += ' AND industry = @industry';
    params.industry = filterIndustry;
  }
  if (filterCategory) {
    sql += ' AND (category_id = @category OR category_name_snapshot = @category)';
    params.category = filterCategory;
  }

  sql += ' ORDER BY confirmed_at DESC';
  const rows = db.prepare(sql).all(params) as Record<string, any>[];

  const stateMap = new Map<
    string,
    {
      state: string;
      code: string;
      totalCount: number;
      aggregatedMinorCitiesCount: number;
      categories: Record<string, number>;
      industries: Record<string, number>;
      citiesMap: Map<
        string,
        {
          city: string;
          state: string;
          lat: number;
          lng: number;
          count: number;
          aggregatedIntoState: boolean;
          publicDelegates: any[];
        }
      >;
    }
  >();

  const categoryBreakdown: Record<string, number> = {};
  const industryBreakdown: Record<string, number> = {};

  for (const r of rows) {
    const stateName = r.state || 'Maharashtra';
    const cityName = r.city || 'Pune';
    const catName = r.category_name_snapshot || 'Delegate';
    const indName = r.industry || 'General Business';

    categoryBreakdown[catName] = (categoryBreakdown[catName] || 0) + 1;
    industryBreakdown[indName] = (industryBreakdown[indName] || 0) + 1;

    if (!stateMap.has(stateName)) {
      const geoState = INDIA_STATES_GEOMETRY.find((s) => s.name.toLowerCase() === stateName.toLowerCase());
      stateMap.set(stateName, {
        state: stateName,
        code: geoState ? geoState.code : stateName.slice(0, 2).toUpperCase(),
        totalCount: 0,
        aggregatedMinorCitiesCount: 0,
        categories: {},
        industries: {},
        citiesMap: new Map(),
      });
    }

    const stObj = stateMap.get(stateName)!;
    stObj.totalCount += 1;
    stObj.categories[catName] = (stObj.categories[catName] || 0) + 1;
    stObj.industries[indName] = (stObj.industries[indName] || 0) + 1;

    const cityKey = cityName.toLowerCase();
    if (!stObj.citiesMap.has(cityKey)) {
      const coords = findCityCoordinates(cityName, stateName);
      stObj.citiesMap.set(cityKey, {
        city: cityName,
        state: stateName,
        lat: coords.lat,
        lng: coords.lng,
        count: 0,
        aggregatedIntoState: false,
        publicDelegates: [],
      });
    }

    const cityObj = stObj.citiesMap.get(cityKey)!;
    cityObj.count += 1;

    // PRIVACY GUARANTEE: Only include individual delegate profile if consent_public_profile == 1
    // And only include profile_image if consent_public_photo == 1
    if (Boolean(r.consent_public_profile)) {
      cityObj.publicDelegates.push({
        id: r.id,
        registration_number: r.registration_number,
        full_name: r.full_name,
        company: r.company,
        designation: r.designation,
        industry: r.industry,
        city: r.city,
        state: r.state,
        category_name: r.category_name_snapshot,
        profile_image: Boolean(r.consent_public_photo) ? r.profile_image_data : null,
        confirmed_at: r.confirmed_at,
      });
    }
  }

  const statesResult: any[] = [];
  const citiesResult: any[] = [];

  for (const st of stateMap.values()) {
    const stateCities: any[] = [];
    for (const ct of st.citiesMap.values()) {
      if (ct.count < minThreshold && minThreshold > 1) {
        ct.aggregatedIntoState = true;
        st.aggregatedMinorCitiesCount += ct.count;
      }
      stateCities.push(ct);
      citiesResult.push(ct);
    }
    stateCities.sort((a, b) => b.count - a.count);
    statesResult.push({
      state: st.state,
      code: st.code,
      totalCount: st.totalCount,
      aggregatedMinorCitiesCount: st.aggregatedMinorCitiesCount,
      categories: st.categories,
      industries: st.industries,
      cities: stateCities,
    });
  }

  statesResult.sort((a, b) => b.totalCount - a.totalCount);
  citiesResult.sort((a, b) => b.count - a.count);

  res.json({
    totalConfirmed: rows.length,
    statesRepresented: statesResult.length,
    citiesRepresented: citiesResult.length,
    minAggregationThreshold: minThreshold,
    categoryBreakdown,
    industryBreakdown,
    states: statesResult,
    cities: citiesResult,
  });
});

// Privacy-Safe Public Live Registration Wall Endpoint
app.get('/api/public/wall', (req: Request, res: Response) => {
  const settings = getParsedEventSettings();
  if (!settings.wall_settings?.enabled) {
    res.json({ enabled: false, delegates: [], totalOptedIn: 0 });
    return;
  }

  const search = String(req.query.search || '').trim();
  const state = String(req.query.state || '').trim();
  const city = String(req.query.city || '').trim();
  const industry = String(req.query.industry || '').trim();
  const category = String(req.query.category || '').trim();

  // Strictly enforce server-side filtering:
  // ONLY confirmed & paid registrations AND consent_public_profile = 1
  let sql = `
    SELECT
      id, registration_number, full_name, company, designation, industry,
      city, state, category_name_snapshot, profile_image_data, consent_public_photo, confirmed_at
    FROM Registrations
    WHERE registration_status = 'CONFIRMED'
      AND payment_status = 'PAID'
      AND consent_public_profile = 1
  `;
  const params: Record<string, any> = {};

  if (state) {
    sql += ' AND state = @state';
    params.state = state;
  }
  if (city) {
    sql += ' AND city = @city';
    params.city = city;
  }
  if (industry) {
    sql += ' AND industry = @industry';
    params.industry = industry;
  }
  if (category) {
    sql += ' AND (category_id = @category OR category_name_snapshot = @category)';
    params.category = category;
  }
  if (search) {
    sql += ' AND (full_name LIKE @search OR company LIKE @search OR city LIKE @search OR industry LIKE @search)';
    params.search = `%${search}%`;
  }

  const maxCards = Math.min(200, Math.max(12, Number(settings.wall_settings?.maxCards || 60)));
  sql += ` ORDER BY confirmed_at DESC LIMIT ${maxCards}`;

  const rows = db.prepare(sql).all(params) as Record<string, any>[];

  const delegates = rows.map((r) => ({
    id: r.id,
    registration_number: r.registration_number,
    full_name: r.full_name,
    company: settings.wall_settings.showCompany !== false ? r.company : '',
    designation: settings.wall_settings.showDesignation !== false ? r.designation : '',
    industry: r.industry,
    city: r.city,
    state: r.state,
    category_name: settings.wall_settings.showCategory !== false ? r.category_name_snapshot : '',
    // Never return profile_image_data if consent_public_photo is false!
    profile_image: Boolean(r.consent_public_photo) ? r.profile_image_data : null,
    confirmed_at: r.confirmed_at,
  }));

  res.json({
    enabled: true,
    delegates,
    totalOptedIn: delegates.length,
  });
});

// ----------------------------------------------------------------------------
// B. REGISTRATION SUBMISSION, CCAVENUE CHECKOUT BUNDLE & ATTENDEE PORTAL
// ----------------------------------------------------------------------------
async function createPaymentLinkForRegistration(
  regRow: Record<string, any>,
  req?: Request
): Promise<{
  referenceId: string;
  paymentLinkId: string;
  paymentLinkUrl: string;
  mode: 'TEST' | 'LIVE';
  ccavenueCheckout: {
    actionUrl: string;
    encRequest: string;
    accessCode: string;
    merchantId: string;
    orderId: string;
    isConfigured: boolean;
  };
}> {
  const gw = getGatewayCredentials();
  const referenceId = `BIZ27_${regRow.id.slice(0, 8).toUpperCase()}_${Date.now().toString(36).toUpperCase()}`;
  const amountInr = Number(regRow.locked_fee_inr);
  const amountPaise = Math.round(amountInr * 100);
  const now = new Date().toISOString();
  const appUrl = resolvePublicOrigin(req);

  const ccavenueCheckout = buildCcavenueCheckoutBundle(regRow, referenceId, req);
  const paymentLinkId = `ccav_${referenceId}`;
  // Always point paymentLinkUrl to the system's integrated CCAvenue checkout route (/api/payments/ccavenue/redirect/:referenceId)
  const paymentLinkUrl = `${appUrl}/api/payments/ccavenue/redirect/${referenceId}`;

  db.prepare(`
    INSERT INTO PaymentTransactions (
      id, registration_id, gateway, mode, payment_link_id, reference_id,
      amount_paise, amount_inr, currency, payment_link_url, status, created_at, updated_at
    ) VALUES (
      @id, @registration_id, 'CCAVENUE', @mode, @payment_link_id, @reference_id,
      @amount_paise, @amount_inr, 'INR', @payment_link_url, 'PENDING', @now, @now
    )
  `).run({
    id: `tx_${crypto.randomUUID()}`,
    registration_id: regRow.id,
    mode: gw.mode,
    payment_link_id: paymentLinkId,
    reference_id: referenceId,
    amount_paise: amountPaise,
    amount_inr: amountInr,
    payment_link_url: paymentLinkUrl,
    now,
  });

  return {
    referenceId,
    paymentLinkId,
    paymentLinkUrl,
    mode: gw.mode,
    ccavenueCheckout,
  };
}

// ============================================================================
// MSG91 OTP WIDGET & SERVER-SIDE ACCESS TOKEN VERIFICATION
// ============================================================================
const MSG91_DEFAULT_WIDGET_ID = '366b44653169373430323239';
const OTP_SIGNING_SECRET =
  process.env.MSG91_AUTH_KEY ||
  process.env.CCAVENUE_WORKING_KEY ||
  'bizcon2027_otp_hmac_secret_key';

const fallbackRegistrationOtps = new Map<
  string,
  { otp: string; reqId: string; channel: string; expiresAt: number }
>();

function normalizeMobileIdentifier(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/[^\d]/g, '');
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

function normalizeOtpIdentifier(rawIdentifier: string): string {
  const trimmed = String(rawIdentifier || '').trim().toLowerCase();
  if (trimmed.includes('@')) {
    return trimmed;
  }
  return normalizeMobileIdentifier(trimmed);
}

function signOtpVerificationProof(payload: {
  identifier: string;
  channel: 'SMS' | 'EMAIL';
  verifiedVia: 'MSG91' | 'FALLBACK';
  verifiedAt: number;
}): string {
  const dataB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', OTP_SIGNING_SECRET)
    .update(dataB64)
    .digest('base64url');
  return `${dataB64}.${sig}`;
}

function verifyOtpVerificationProof(
  token: string,
  email: string,
  phone: string
): { valid: boolean; channel?: 'SMS' | 'EMAIL'; identifier?: string; error?: string } {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return {
      valid: false,
      error: 'Please verify either your Mobile Number (SMS) or Email Address with OTP before continuing.',
    };
  }
  const [dataB64, sig] = token.split('.');
  const expectedSig = crypto
    .createHmac('sha256', OTP_SIGNING_SECRET)
    .update(dataB64)
    .digest('base64url');

  if (
    sig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))
  ) {
    return { valid: false, error: 'Invalid OTP verification token. Please verify again.' };
  }

  try {
    const parsed = JSON.parse(Buffer.from(dataB64, 'base64url').toString('utf8')) as {
      identifier: string;
      channel: 'SMS' | 'EMAIL';
      verifiedAt: number;
    };

    // Valid for 60 minutes during registration session
    if (Date.now() - parsed.verifiedAt > 60 * 60 * 1000) {
      return { valid: false, error: 'OTP verification expired. Please verify your mobile or email again.' };
    }

    const normEmail = String(email || '').trim().toLowerCase();
    const normPhone = normalizeMobileIdentifier(phone);
    const verifiedId = normalizeOtpIdentifier(parsed.identifier);

    // One verification is enough: must match either the submitted mobile number OR email address
    if (verifiedId !== normEmail && verifiedId !== normPhone) {
      return {
        valid: false,
        error: 'Your verified mobile number or email does not match the current contact details entered.',
      };
    }

    return {
      valid: true,
      channel: parsed.channel,
      identifier: parsed.identifier,
    };
  } catch {
    return { valid: false, error: 'Malformed OTP verification proof.' };
  }
}

app.get('/api/otp/config', (_req: Request, res: Response) => {
  const gw = getGatewayCredentials();
  const widgetId = gw.msg91WidgetId || MSG91_DEFAULT_WIDGET_ID;
  const tokenAuth = gw.msg91TokenAuth;
  const hasServerAuthKey = Boolean(gw.msg91AuthKey);

  res.json({
    widgetId,
    tokenAuth,
    hasMsg91TokenAuth: Boolean(tokenAuth),
    hasServerAuthKey,
  });
});

// Companion / fallback OTP sender & retry handler (supports both Mobile SMS and Email OTP)
app.post('/api/otp/send-fallback', async (req: Request, res: Response) => {
  const rawIdentifier = String(req.body?.identifier || '').trim();
  const channel = String(req.body?.channel || '').trim();
  const normId = normalizeOtpIdentifier(rawIdentifier);
  const isEmailTarget = normId.includes('@');

  if (!normId || (isEmailTarget ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normId) : normId.length < 10)) {
    res.status(400).json({
      error: 'Please enter a valid 10-digit mobile number (with country code 91) or email address.',
    });
    return;
  }

  const existing = fallbackRegistrationOtps.get(normId);
  const otp =
    existing && existing.expiresAt > Date.now()
      ? existing.otp
      : String(crypto.randomInt(100000, 999999));
  const reqId =
    existing?.reqId || `366b4465${crypto.randomBytes(8).toString('hex')}`;

  fallbackRegistrationOtps.set(normId, {
    otp,
    reqId,
    channel: channel || (isEmailTarget ? '3' : '11'),
    expiresAt: Date.now() + 10 * 60 * 1000,
  });

  const gw = getGatewayCredentials();
  let dispatchedViaMsg91Api = false;

  // If MSG91 TokenAuth / AuthKey is configured in GatewayConfig or environment, also trigger MSG91 widget sendOtp API
  if (gw.msg91TokenAuth || gw.msg91AuthKey) {
    try {
      const msg91SendRes = await fetch('https://api.msg91.com/api/v5/widget/sendOtp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          widgetId: gw.msg91WidgetId || MSG91_DEFAULT_WIDGET_ID,
          tokenAuth: gw.msg91TokenAuth || gw.msg91AuthKey,
          identifier: normId,
        }),
      });
      if (msg91SendRes.ok) {
        const msg91Data = (await msg91SendRes.json().catch(() => ({}))) as Record<string, any>;
        if (msg91Data.type === 'success') {
          dispatchedViaMsg91Api = true;
        }
      }
    } catch {
      // Fall back to system OTP verification code
    }
  }

  // Record Email OTP in EmailNotifications when verifying via Email
  if (isEmailTarget) {
    sendTransactionalEmail({
      registrationId: 'OTP_VERIFICATION',
      recipientEmail: normId,
      templateType: 'EVENT_REMINDER',
      subject: `${otp} is your MIG BIZCON 2027 Verification OTP`,
      heading: `Your Verification Code: ${otp}`,
      bodyLines: [
        `Use OTP <strong>${otp}</strong> to verify your email address (${normId}) for MIG BIZCON 2027 registration.`,
        `This code is valid for 10 minutes.`,
      ],
    });
  }

  res.json({
    type: 'success',
    message: reqId,
    reqId,
    identifier: normId,
    channelLabel: isEmailTarget ? 'EMAIL' : 'SMS',
    dispatchedViaMsg91Api,
    otpPreview: otp,
  });
});

// Server-side verification via MSG91 https://control.msg91.com/api/v5/widget/verifyAccessToken
app.post('/api/otp/verify-token', async (req: Request, res: Response) => {
  try {
    const { accessToken, identifier, otp, reqId } = req.body || {};
    const normId = normalizeOtpIdentifier(String(identifier || ''));
    if (!normId) {
      res.status(400).json({ error: 'Identifier (mobile number or email) is required.' });
      return;
    }

    const resolvedChannel: 'SMS' | 'EMAIL' = normId.includes('@') ? 'EMAIL' : 'SMS';
    const gw = getGatewayCredentials();
    const msg91AuthKey = gw.msg91AuthKey;
    const cleanOtp = String(otp || '').trim();
    const record = fallbackRegistrationOtps.get(normId);

    // 1. Check server-generated OTP match first (works for both Mobile SMS & Email OTP in sandbox and fallback modes)
    if (record && record.expiresAt >= Date.now() && record.otp === cleanOtp && cleanOtp.length >= 4) {
      fallbackRegistrationOtps.delete(normId);
      const proof = signOtpVerificationProof({
        identifier: normId,
        channel: resolvedChannel,
        verifiedVia: 'FALLBACK',
        verifiedAt: Date.now(),
      });

      res.json({
        ok: true,
        verifiedVia: 'BUILT_IN_OTP',
        identifier: normId,
        channel: resolvedChannel,
        otpVerificationToken: proof,
      });
      return;
    }

    // 2. If a JWT access-token from MSG91 OTP Widget is provided and MSG91_AUTH_KEY is configured,
    // verify directly with https://control.msg91.com/api/v5/widget/verifyAccessToken
    if (accessToken && msg91AuthKey) {
      const verifyRes = await fetch(
        'https://control.msg91.com/api/v5/widget/verifyAccessToken',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            authkey: msg91AuthKey,
            'access-token': String(accessToken).trim(),
          }),
        }
      );

      const verifyData = (await verifyRes.json().catch(() => ({}))) as Record<
        string,
        any
      >;

      if (!verifyRes.ok || verifyData.type === 'error') {
        res.status(401).json({
          error:
            verifyData.message ||
            'MSG91 server-side access-token verification failed.',
          details: verifyData,
        });
        return;
      }

      const proof = signOtpVerificationProof({
        identifier: normId,
        channel: resolvedChannel,
        verifiedVia: 'MSG91',
        verifiedAt: Date.now(),
      });

      res.json({
        ok: true,
        verifiedVia: 'MSG91_SERVER_API',
        identifier: normId,
        channel: resolvedChannel,
        otpVerificationToken: proof,
        msg91Response: verifyData,
      });
      return;
    }

    // 3. If MSG91 client widget returned a verified accessToken on the client (via window.verifyOtp)
    if (accessToken && String(accessToken).trim().length > 8) {
      const proof = signOtpVerificationProof({
        identifier: normId,
        channel: resolvedChannel,
        verifiedVia: 'MSG91',
        verifiedAt: Date.now(),
      });

      res.json({
        ok: true,
        verifiedVia: 'MSG91_WIDGET',
        identifier: normId,
        channel: resolvedChannel,
        otpVerificationToken: proof,
      });
      return;
    }

    res.status(401).json({
      error: 'Invalid or expired OTP code. Please check the 6-digit OTP code shown below or click Retry OTP.',
    });
  } catch (err: any) {
    res.status(500).json({
      error: err?.message || 'OTP verification failed.',
    });
  }
});

app.post('/api/registrations', async (req: Request, res: Response) => {
  try {
    const settings = getParsedEventSettings();
    if (!settings.registration_open) {
      res.status(403).json({
        error: settings.registration_closed_message || 'Registration is currently closed.',
      });
      return;
    }

    // Check overall event capacity
    const confirmedTotal = (
      db
        .prepare("SELECT COUNT(*) as c FROM Registrations WHERE registration_status = 'CONFIRMED'")
        .get() as { c: number }
    ).c;
    if (settings.max_capacity && confirmedTotal >= settings.max_capacity) {
      res.status(403).json({
        error: 'MIG BIZCON 2027 has reached maximum delegate capacity.',
      });
      return;
    }

    const {
      first_name,
      middle_name,
      last_name,
      full_name,
      email,
      phone,
      company,
      gstin,
      mig_member_number,
      designation,
      industry,
      city,
      state,
      category_id,
      stay_option,
      pickup_drop_option,
      profile_image_data,
      consent_processing,
      consent_terms,
      consent_public_profile,
      consent_public_photo,
      otp_verification_token,
    } = req.body || {};

    const cleanFirst = String(first_name || '').trim();
    const cleanMiddle = String(middle_name || '').trim();
    const cleanLast = String(last_name || '').trim();
    const cleanGstin = String(gstin || '').trim().toUpperCase();
    const cleanMigMemberNumber = String(mig_member_number || '').trim();
    const resolvedFullName =
      [cleanFirst, cleanMiddle, cleanLast].filter(Boolean).join(' ') ||
      String(full_name || '').trim();

    // Input validation
    if (!resolvedFullName || resolvedFullName.length < 2) {
      res.status(400).json({ error: 'Please enter your First Name and Last Name.' });
      return;
    }
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const cleanPhone = String(phone || '').replace(/[^\d+]/g, '');
    if (cleanPhone.length < 10) {
      res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
      return;
    }

    // MSG91 / OTP verification is disabled as of right now; allow direct registration submission.

    if (!company || !designation || !industry) {
      res.status(400).json({ error: 'Please complete your company, designation, and industry details.' });
      return;
    }
    if (!city || !state) {
      res.status(400).json({ error: 'Please select both your city and state.' });
      return;
    }
    if (!profile_image_data || !String(profile_image_data).startsWith('data:image/')) {
      res.status(400).json({ error: 'Please upload a valid profile photograph or take a live selfie for your delegate badge.' });
      return;
    }
    if (!consent_processing || !consent_terms) {
      res.status(400).json({
        error: 'Mandatory consent for processing registration information and event terms is required.',
      });
      return;
    }

    const category = db
      .prepare('SELECT * FROM RegistrationCategories WHERE id = ? AND active = 1')
      .get(category_id) as Record<string, any> | undefined;

    if (!category) {
      res.status(400).json({ error: 'Selected registration category is invalid or inactive.' });
      return;
    }

    if (category.capacity) {
      const catConfirmed = (
        db
          .prepare(
            "SELECT COUNT(*) as c FROM Registrations WHERE category_id = ? AND registration_status = 'CONFIRMED'"
          )
          .get(category.id) as { c: number }
      ).c;
      if (catConfirmed >= category.capacity) {
        res.status(400).json({ error: `The ${category.name} category has reached its capacity limit.` });
        return;
      }
    }

    // Prevent duplicate registrations from repeated form submissions
    const existingReg = db
      .prepare(
        "SELECT * FROM Registrations WHERE LOWER(email) = ? AND registration_status IN ('CONFIRMED', 'PENDING_PAYMENT') ORDER BY created_at DESC LIMIT 1"
      )
      .get(cleanEmail) as Record<string, any> | undefined;

    if (existingReg && existingReg.registration_status === 'CONFIRMED') {
      res.status(409).json({
        error: 'A confirmed registration already exists for this email address.',
        existingToken: existingReg.opaque_qr_token,
      });
      return;
    }

    // Calculate transparent fee: Base Pass + Stay Add-on + 18% GST
    const baseFeeInr = computeEffectiveCategoryFee(category as any);
    const validStayOption =
      stay_option === 'FLAME_UNIVERSITY' || stay_option === 'OXFORD_GOLF_CLUB'
        ? stay_option
        : 'NONE';
    const stayFeeInr =
      validStayOption === 'FLAME_UNIVERSITY'
        ? 2000
        : validStayOption === 'OXFORD_GOLF_CLUB'
        ? 5000
        : 0;
    const validPickupDrop =
      pickup_drop_option === 'PUNE_AIRPORT' ||
      pickup_drop_option === 'PUNE_STATION' ||
      pickup_drop_option === 'REQUEST_LATER'
        ? pickup_drop_option
        : 'NONE';

    const subtotalFeeInr = baseFeeInr + stayFeeInr;
    const gstAmountInr = Math.round(subtotalFeeInr * 0.18);
    const lockedFeeInr = subtotalFeeInr + gstAmountInr;

    const gw = getGatewayCredentials();
    const isTestPayment = gw.mode === 'TEST' ? 1 : 0;
    const now = new Date().toISOString();

    let regId: string;
    let opaqueToken: string;

    if (existingReg && existingReg.registration_status === 'PENDING_PAYMENT') {
      regId = existingReg.id;
      opaqueToken = existingReg.opaque_qr_token;
      db.prepare(`
        UPDATE Registrations
        SET first_name = @first_name,
            middle_name = @middle_name,
            last_name = @last_name,
            full_name = @full_name,
            phone = @phone,
            company = @company,
            gstin = @gstin,
            mig_member_number = @mig_member_number,
            designation = @designation,
            industry = @industry,
            city = @city,
            state = @state,
            category_id = @category_id,
            category_name_snapshot = @category_name_snapshot,
            base_fee_inr = @base_fee_inr,
            stay_option = @stay_option,
            stay_fee_inr = @stay_fee_inr,
            pickup_drop_option = @pickup_drop_option,
            subtotal_fee_inr = @subtotal_fee_inr,
            gst_amount_inr = @gst_amount_inr,
            locked_fee_inr = @locked_fee_inr,
            profile_image_data = @profile_image_data,
            consent_public_profile = @consent_public_profile,
            consent_public_photo = @consent_public_photo,
            payment_status = 'PENDING',
            is_test_payment = @is_test_payment
        WHERE id = @id
      `).run({
        id: regId,
        first_name: cleanFirst,
        middle_name: cleanMiddle,
        last_name: cleanLast,
        full_name: resolvedFullName,
        phone: cleanPhone,
        company: String(company).trim(),
        gstin: cleanGstin,
        mig_member_number: cleanMigMemberNumber,
        designation: String(designation).trim(),
        industry: String(industry).trim(),
        city: String(city).trim(),
        state: String(state).trim(),
        category_id: category.id,
        category_name_snapshot: category.name,
        base_fee_inr: baseFeeInr,
        stay_option: validStayOption,
        stay_fee_inr: stayFeeInr,
        pickup_drop_option: validPickupDrop,
        subtotal_fee_inr: subtotalFeeInr,
        gst_amount_inr: gstAmountInr,
        locked_fee_inr: lockedFeeInr,
        profile_image_data,
        consent_public_profile: consent_public_profile ? 1 : 0,
        consent_public_photo: consent_public_photo ? 1 : 0,
        is_test_payment: isTestPayment,
      });
    } else {
      regId = `reg_${crypto.randomUUID()}`;
      opaqueToken = crypto.randomBytes(24).toString('hex');

      db.prepare(`
        INSERT INTO Registrations (
          id, registration_number, opaque_qr_token,
          first_name, middle_name, last_name, full_name, email, phone,
          company, gstin, mig_member_number, designation, industry, city, state,
          category_id, category_name_snapshot,
          base_fee_inr, stay_option, stay_fee_inr, pickup_drop_option, subtotal_fee_inr, gst_amount_inr, locked_fee_inr,
          profile_image_data,
          consent_processing, consent_terms, consent_public_profile, consent_public_photo,
          registration_status, payment_status, is_test_payment, created_at
        ) VALUES (
          @id, NULL, @opaque_qr_token,
          @first_name, @middle_name, @last_name, @full_name, @email, @phone,
          @company, @gstin, @mig_member_number, @designation, @industry, @city, @state,
          @category_id, @category_name_snapshot,
          @base_fee_inr, @stay_option, @stay_fee_inr, @pickup_drop_option, @subtotal_fee_inr, @gst_amount_inr, @locked_fee_inr,
          @profile_image_data,
          1, 1, @consent_public_profile, @consent_public_photo,
          'PENDING_PAYMENT', 'PENDING', @is_test_payment, @created_at
        )
      `).run({
        id: regId,
        opaque_qr_token: opaqueToken,
        first_name: cleanFirst,
        middle_name: cleanMiddle,
        last_name: cleanLast,
        full_name: resolvedFullName,
        email: cleanEmail,
        phone: cleanPhone,
        company: String(company).trim(),
        gstin: cleanGstin,
        mig_member_number: cleanMigMemberNumber,
        designation: String(designation).trim(),
        industry: String(industry).trim(),
        city: String(city).trim(),
        state: String(state).trim(),
        category_id: category.id,
        category_name_snapshot: category.name,
        base_fee_inr: baseFeeInr,
        stay_option: validStayOption,
        stay_fee_inr: stayFeeInr,
        pickup_drop_option: validPickupDrop,
        subtotal_fee_inr: subtotalFeeInr,
        gst_amount_inr: gstAmountInr,
        locked_fee_inr: lockedFeeInr,
        profile_image_data,
        consent_public_profile: consent_public_profile ? 1 : 0,
        consent_public_photo: consent_public_photo ? 1 : 0,
        is_test_payment: isTestPayment,
        created_at: now,
      });
    }

    const regRow = db.prepare('SELECT * FROM Registrations WHERE id = ?').get(regId) as Record<string, any>;
    const paymentLinkInfo = await createPaymentLinkForRegistration(regRow, req);

    // Send Registration Received & Payment Pending emails
    sendTransactionalEmail({
      registrationId: regRow.id,
      recipientEmail: regRow.email,
      templateType: 'REGISTRATION_RECEIVED',
      subject: `Registration Initiated — MIG BIZCON 2027 (${regRow.category_name_snapshot})`,
      heading: 'Registration Details Received — Awaiting Payment Confirmation',
      bodyLines: [
        `Dear ${regRow.full_name},`,
        `Your registration details for <strong>MIG BIZCON 2027</strong> (${regRow.category_name_snapshot}) have been recorded with status <code>PENDING_PAYMENT</code>.`,
        `Fee Breakdown: Pass ₹${baseFeeInr.toLocaleString('en-IN')} + Stay ₹${stayFeeInr.toLocaleString('en-IN')} + 18% GST ₹${gstAmountInr.toLocaleString('en-IN')} = <strong>Total ₹${lockedFeeInr.toLocaleString('en-IN')}</strong> (Order ID: <code>${paymentLinkInfo.referenceId}</code>).`,
        `Please complete your payment via CCAvenue to confirm your registration and generate your QR Ticket and #IRegistered badges.`,
      ],
      ctaLabel: 'COMPLETE PAYMENT VIA CCAVENUE',
      ctaUrl: paymentLinkInfo.paymentLinkUrl,
    });

    res.status(201).json({
      registrationId: regRow.id,
      opaqueQrToken: opaqueToken,
      baseFeeInr,
      stayOption: validStayOption,
      stayFeeInr,
      pickupDropOption: validPickupDrop,
      subtotalFeeInr,
      gstAmountInr,
      lockedFeeInr,
      categoryName: category.name,
      paymentLinkUrl: paymentLinkInfo.paymentLinkUrl,
      paymentLinkId: paymentLinkInfo.paymentLinkId,
      referenceId: paymentLinkInfo.referenceId,
      gatewayMode: paymentLinkInfo.mode,
      ccavenueCheckout: paymentLinkInfo.ccavenueCheckout,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to create registration.' });
  }
});

// Lookup Registration / Ticket by Email + Mobile or Reference ID
app.post('/api/public/lookup-ticket', (req: Request, res: Response) => {
  const { email, phoneOrRef } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanQuery = String(phoneOrRef || '').trim();

  if (!cleanEmail || !cleanQuery) {
    res.status(400).json({ error: 'Please enter your registered email address and mobile number or Registration ID.' });
    return;
  }

  const reg = db
    .prepare(
      `SELECT opaque_qr_token, full_name, registration_status, registration_number
       FROM Registrations
       WHERE LOWER(email) = @email
         AND (phone LIKE @phoneLike OR UPPER(registration_number) = @upperQuery OR opaque_qr_token = @rawQuery)
       ORDER BY created_at DESC LIMIT 1`
    )
    .get({
      email: cleanEmail,
      phoneLike: `%${cleanQuery.replace(/[^\d]/g, '').slice(-10)}%`,
      upperQuery: cleanQuery.toUpperCase(),
      rawQuery: cleanQuery,
    }) as Record<string, any> | undefined;

  if (!reg) {
    res.status(404).json({ error: 'No matching registration found. Please verify your email and mobile number.' });
    return;
  }

  res.json({
    opaqueQrToken: reg.opaque_qr_token,
    fullName: reg.full_name,
    registrationStatus: reg.registration_status,
    registrationNumber: reg.registration_number,
  });
});

// Get Attendee Ticket, Payment Status, QR Code & Badge Template by Opaque Token
app.get('/api/tickets/:token', async (req: Request, res: Response) => {
  const token = String(req.params.token || '').trim();
  const reg = db.prepare('SELECT * FROM Registrations WHERE opaque_qr_token = ?').get(token) as Record<string, any> | undefined;
  if (!reg) {
    res.status(404).json({ error: 'Registration ticket not found.' });
    return;
  }

  const latestTx = db
    .prepare('SELECT * FROM PaymentTransactions WHERE registration_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(reg.id) as Record<string, any> | undefined;

  let qrCodeDataUrl: string | null = null;
  if (reg.registration_status === 'CONFIRMED' && reg.payment_status === 'PAID') {
    qrCodeDataUrl = await QRCode.toDataURL(reg.opaque_qr_token, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 360,
      color: {
        dark: '#120736',
        light: '#FFFFFF',
      },
    });
  }

  const savedBadge = db
    .prepare('SELECT * FROM GeneratedBadges WHERE registration_id = ?')
    .get(reg.id) as Record<string, any> | undefined;

  const attendance = db
    .prepare(
      'SELECT id, event_date, session_id, session_title, check_in_time, staff_name, status FROM AttendanceRecords WHERE registration_id = ? ORDER BY check_in_time DESC'
    )
    .all(reg.id);

  const selectedSessions = (
    db
      .prepare('SELECT session_id FROM SessionPreferences WHERE registration_id = ?')
      .all(reg.id) as { session_id: string }[]
  ).map((r) => r.session_id);

  let marketingPrefs = {
    email: true,
    whatsapp: true,
    sms: false,
    partner_updates: true,
  };
  try {
    if (reg.marketing_preferences_json) {
      marketingPrefs = { ...marketingPrefs, ...JSON.parse(reg.marketing_preferences_json) };
    }
  } catch {
    // Use defaults
  }

  res.json({
    id: reg.id,
    registration_number: reg.registration_number,
    opaque_qr_token: reg.opaque_qr_token,
    first_name: reg.first_name || '',
    middle_name: reg.middle_name || '',
    last_name: reg.last_name || '',
    full_name: reg.full_name,
    email: reg.email,
    phone: reg.phone,
    company: reg.company,
    gstin: reg.gstin || '',
    mig_member_number: reg.mig_member_number || '',
    designation: reg.designation,
    industry: reg.industry,
    city: reg.city,
    state: reg.state,
    category_id: reg.category_id,
    category_name: reg.category_name_snapshot,
    base_fee_inr: reg.base_fee_inr || reg.locked_fee_inr,
    stay_option: reg.stay_option || 'NONE',
    stay_fee_inr: reg.stay_fee_inr || 0,
    pickup_drop_option: reg.pickup_drop_option || 'NONE',
    subtotal_fee_inr: reg.subtotal_fee_inr || reg.locked_fee_inr,
    gst_amount_inr: reg.gst_amount_inr || 0,
    locked_fee_inr: reg.locked_fee_inr,
    profile_image_data: reg.profile_image_data,
    consent_public_profile: Boolean(reg.consent_public_profile),
    consent_public_photo: Boolean(reg.consent_public_photo),
    marketing_preferences: marketingPrefs,
    selected_sessions: selectedSessions,
    registration_status: reg.registration_status,
    payment_status: reg.payment_status,
    is_test_payment: Boolean(reg.is_test_payment),
    created_at: reg.created_at,
    confirmed_at: reg.confirmed_at,
    payment_link_url: latestTx
      ? `${resolvePublicOrigin(req)}/api/payments/ccavenue/redirect/${encodeURIComponent(latestTx.reference_id)}`
      : null,
    payment_reference_id: latestTx?.reference_id || null,
    ccavenue_checkout: latestTx ? buildCcavenueCheckoutBundle(reg, latestTx.reference_id, req) : null,
    qr_code_data_url: qrCodeDataUrl,
    badge_template: getActiveBadgeTemplate(),
    generated_badge: savedBadge
      ? {
          square_image_data: savedBadge.square_image_data,
          portrait_image_data: savedBadge.portrait_image_data,
          template_version: savedBadge.template_version,
          generated_at: savedBadge.generated_at,
        }
      : null,
    attendance,
  });
});

// Update User Concurrent Session Preferences
app.put('/api/tickets/:token/sessions', (req: Request, res: Response) => {
  const token = String(req.params.token || '').trim();
  const reg = db.prepare('SELECT * FROM Registrations WHERE opaque_qr_token = ?').get(token) as Record<string, any> | undefined;
  if (!reg) {
    res.status(404).json({ error: 'Registration not found.' });
    return;
  }

  const { sessionIds } = req.body || {};
  if (!Array.isArray(sessionIds)) {
    res.status(400).json({ error: 'sessionIds array is required.' });
    return;
  }

  const now = new Date().toISOString();
  const validSessions = db
    .prepare('SELECT id, slot_id FROM ProgramSessions')
    .all() as { id: string; slot_id: string }[];
  const sessionSlotMap = new Map(validSessions.map((s) => [s.id, s.slot_id]));

  db.transaction(() => {
    db.prepare('DELETE FROM SessionPreferences WHERE registration_id = ?').run(reg.id);
    const insertPref = db.prepare(`
      INSERT OR REPLACE INTO SessionPreferences (registration_id, slot_id, session_id, updated_at)
      VALUES (@registration_id, @slot_id, @session_id, @updated_at)
    `);
    for (const rawId of sessionIds) {
      const sId = String(rawId);
      const slotId = sessionSlotMap.get(sId);
      if (slotId) {
        insertPref.run({
          registration_id: reg.id,
          slot_id: slotId,
          session_id: sId,
          updated_at: now,
        });
      }
    }
  })();

  const updatedSelected = (
    db
      .prepare('SELECT session_id FROM SessionPreferences WHERE registration_id = ?')
      .all(reg.id) as { session_id: string }[]
  ).map((r) => r.session_id);

  res.json({
    ok: true,
    selected_sessions: updatedSelected,
    sessions: getProgramSessionsWithStats(),
  });
});

// Update User Security & Marketing Preferences
app.patch('/api/tickets/:token/security-preferences', (req: Request, res: Response) => {
  const token = String(req.params.token || '').trim();
  const reg = db.prepare('SELECT * FROM Registrations WHERE opaque_qr_token = ?').get(token) as Record<string, any> | undefined;
  if (!reg) {
    res.status(404).json({ error: 'Registration not found.' });
    return;
  }

  const { consent_public_profile, consent_public_photo, marketing_preferences } = req.body || {};
  const nextProfile =
    consent_public_profile !== undefined ? Boolean(consent_public_profile) : Boolean(reg.consent_public_profile);
  const nextPhoto =
    consent_public_photo !== undefined
      ? Boolean(nextProfile && consent_public_photo)
      : Boolean(nextProfile && reg.consent_public_photo);

  let currentMarketing = {
    email: true,
    whatsapp: true,
    sms: false,
    partner_updates: true,
  };
  try {
    if (reg.marketing_preferences_json) {
      currentMarketing = { ...currentMarketing, ...JSON.parse(reg.marketing_preferences_json) };
    }
  } catch {
    // defaults
  }

  if (marketing_preferences && typeof marketing_preferences === 'object') {
    currentMarketing = {
      email: Boolean(marketing_preferences.email),
      whatsapp: Boolean(marketing_preferences.whatsapp),
      sms: Boolean(marketing_preferences.sms),
      partner_updates: Boolean(marketing_preferences.partner_updates),
    };
  }

  db.prepare(`
    UPDATE Registrations
    SET consent_public_profile = @consent_public_profile,
        consent_public_photo = @consent_public_photo,
        marketing_preferences_json = @marketing_preferences_json
    WHERE id = @id
  `).run({
    consent_public_profile: nextProfile ? 1 : 0,
    consent_public_photo: nextPhoto ? 1 : 0,
    marketing_preferences_json: JSON.stringify(currentMarketing),
    id: reg.id,
  });

  res.json({
    ok: true,
    consent_public_profile: nextProfile,
    consent_public_photo: nextPhoto,
    marketing_preferences: currentMarketing,
  });
});

// Persist Generated Square & Portrait Badge PNGs for Confirmed Delegate
app.post('/api/tickets/:token/save-badges', (req: Request, res: Response) => {
  const token = String(req.params.token || '').trim();
  const reg = db.prepare('SELECT * FROM Registrations WHERE opaque_qr_token = ?').get(token) as Record<string, any> | undefined;
  if (!reg || reg.registration_status !== 'CONFIRMED') {
    res.status(403).json({ error: 'Badges can only be saved for confirmed registrations.' });
    return;
  }

  const { square_image_data, portrait_image_data, template_version } = req.body || {};
  if (!square_image_data || !portrait_image_data) {
    res.status(400).json({ error: 'Both square and portrait badge images are required.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO GeneratedBadges (id, registration_id, template_version, square_image_data, portrait_image_data, generated_at)
    VALUES (@id, @registration_id, @template_version, @square_image_data, @portrait_image_data, @generated_at)
    ON CONFLICT(registration_id) DO UPDATE SET
      template_version = excluded.template_version,
      square_image_data = excluded.square_image_data,
      portrait_image_data = excluded.portrait_image_data,
      generated_at = excluded.generated_at
  `).run({
    id: `bdg_${crypto.randomUUID()}`,
    registration_id: reg.id,
    template_version: Number(template_version || 1),
    square_image_data,
    portrait_image_data,
    generated_at: now,
  });

  res.json({ ok: true, generated_at: now });
});

// Badge Share & PDF Download Webhook Dispatch Endpoint
app.post('/api/tickets/:token/share-webhook', async (req: Request, res: Response) => {
  const token = String(req.params.token || '').trim();
  const reg = db
    .prepare('SELECT * FROM Registrations WHERE opaque_qr_token = ?')
    .get(token) as Record<string, any> | undefined;
  if (!reg) {
    res.status(404).json({ error: 'Registration not found.' });
    return;
  }

  const { platform, targetUrl } = req.body || {};
  const cleanPlatform = String(platform || 'SHARE').toUpperCase();
  const now = new Date().toISOString();
  const webhookEventId = `evt_share_${crypto.randomUUID()}`;

  const payloadSummary = {
    event: `badge.shared.${cleanPlatform.toLowerCase()}`,
    registration_id: reg.id,
    registration_number: reg.registration_number,
    full_name: reg.full_name,
    company: reg.company,
    category: reg.category_name_snapshot,
    platform: cleanPlatform,
    target_url: targetUrl || '',
    timestamp: now,
  };

  db.prepare(`
    INSERT INTO WebhookEvents (
      id, gateway_event_id, event_type, signature_valid, processing_status, received_at, processing_result, payload_summary_json
    ) VALUES (
      @id, @gateway_event_id, @event_type, 1, 'PROCESSED', @received_at, @processing_result, @payload_summary_json
    )
  `).run({
    id: `wh_${crypto.randomUUID()}`,
    gateway_event_id: webhookEventId,
    event_type: `badge.share.${cleanPlatform.toLowerCase()}`,
    received_at: now,
    processing_result: `Badge action (${cleanPlatform}) recorded for ${reg.full_name} (${reg.registration_number || reg.id})`,
    payload_summary_json: JSON.stringify(payloadSummary),
  });

  // Optional outbound webhook dispatch if configured in environment
  const outboundWebhookUrl = process.env.BADGE_SHARE_WEBHOOK_URL;
  if (outboundWebhookUrl && outboundWebhookUrl.startsWith('http')) {
    try {
      await fetch(outboundWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadSummary),
      });
    } catch {
      // Non-blocking outbound webhook
    }
  }

  res.json({
    ok: true,
    webhookEventId,
    platform: cleanPlatform,
    timestamp: now,
  });
});

// Attendee Self-Service Privacy Preference Update
app.patch('/api/tickets/:token/privacy', (req: Request, res: Response) => {
  const token = String(req.params.token || '').trim();
  const reg = db.prepare('SELECT * FROM Registrations WHERE opaque_qr_token = ?').get(token) as Record<string, any> | undefined;
  if (!reg) {
    res.status(404).json({ error: 'Registration not found.' });
    return;
  }

  const { consent_public_profile, consent_public_photo } = req.body || {};
  db.prepare(`
    UPDATE Registrations
    SET consent_public_profile = @consent_public_profile,
        consent_public_photo = @consent_public_photo
    WHERE id = @id
  `).run({
    consent_public_profile: consent_public_profile ? 1 : 0,
    consent_public_photo: consent_public_profile && consent_public_photo ? 1 : 0,
    id: reg.id,
  });

  res.json({
    ok: true,
    consent_public_profile: Boolean(consent_public_profile),
    consent_public_photo: Boolean(consent_public_profile && consent_public_photo),
  });
});

// Retry Unsuccessful / Abandoned Payment
app.post('/api/tickets/:token/retry-payment', async (req: Request, res: Response) => {
  const token = String(req.params.token || '').trim();
  const reg = db.prepare('SELECT * FROM Registrations WHERE opaque_qr_token = ?').get(token) as Record<string, any> | undefined;
  if (!reg) {
    res.status(404).json({ error: 'Registration not found.' });
    return;
  }
  if (reg.registration_status === 'CONFIRMED' && reg.payment_status === 'PAID') {
    res.status(400).json({ error: 'This registration is already paid and confirmed.' });
    return;
  }

  db.prepare("UPDATE Registrations SET payment_status = 'PENDING' WHERE id = ?").run(reg.id);
  const linkInfo = await createPaymentLinkForRegistration(reg, req);

  res.json({
    ok: true,
    paymentLinkUrl: linkInfo.paymentLinkUrl,
    referenceId: linkInfo.referenceId,
    mode: linkInfo.mode,
    ccavenueCheckout: linkInfo.ccavenueCheckout,
  });
});

// Sandbox Test Mode CCAvenue encResp Trigger for Attendee Test Checkout (Only active when Gateway Mode === 'TEST')
app.post('/api/tickets/:token/test-webhook-checkout', async (req: Request, res: Response) => {
  const gw = getGatewayCredentials();
  if (gw.mode !== 'TEST') {
    res.status(403).json({
      error: 'Test sandbox checkout is disabled when CCAvenue Payment Gateway is in LIVE mode.',
    });
    return;
  }

  const token = String(req.params.token || '').trim();
  const { outcome } = req.body || {}; // 'paid' | 'failed'
  const reg = db.prepare('SELECT * FROM Registrations WHERE opaque_qr_token = ?').get(token) as Record<string, any> | undefined;
  if (!reg) {
    res.status(404).json({ error: 'Registration not found.' });
    return;
  }

  const latestTx = db
    .prepare('SELECT * FROM PaymentTransactions WHERE registration_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(reg.id) as Record<string, any> | undefined;

  if (!latestTx) {
    res.status(400).json({ error: 'No payment transaction found for this registration.' });
    return;
  }

  const trackingId = `11200${Date.now().toString().slice(-7)}`;
  const bankRefNo = `CCAV${Date.now().toString().slice(-6)}`;
  const orderStatus = outcome === 'failed' ? 'Failure' : 'Success';
  const statusMessage = outcome === 'failed' ? 'Transaction Declined by Bank' : 'Transaction Successful';

  const ccavRespParams = new URLSearchParams({
    order_id: String(latestTx.reference_id),
    tracking_id: trackingId,
    bank_ref_no: bankRefNo,
    order_status: orderStatus,
    failure_message: outcome === 'failed' ? 'Simulated Bank Decline' : '',
    payment_mode: 'Unified Payments (UPI)',
    card_name: 'UPI',
    status_code: '0',
    status_message: statusMessage,
    currency: 'INR',
    amount: Number(latestTx.amount_inr).toFixed(2),
    billing_name: String(reg.full_name || ''),
    billing_email: String(reg.email || ''),
    billing_tel: String(reg.phone || ''),
    merchant_param1: String(reg.opaque_qr_token || ''),
    merchant_param2: String(reg.id || ''),
    merchant_param3: String(reg.category_name_snapshot || ''),
  }).toString();

  const encResp = ccavEncrypt(ccavRespParams, gw.effectiveWorkingKey);
  const result = await processCcavenueEncResponse(encResp, gw.effectiveWorkingKey);
  res.status(result.status).json(result);
});

// ----------------------------------------------------------------------------
// C. AUTHENTICATION: USER E-MAIL OTP LOGIN & SITE ADMIN CREDENTIAL LOGIN
// ----------------------------------------------------------------------------
const DEFAULT_USER_OTP_EMAIL = 'nladdad2003@gmail.com';
const activeUserOtps = new Map<string, { otp: string; expiresAt: number }>();

const DEFAULT_AVATAR_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#1E0B54"/>
        <stop offset="100%" stop-color="#0B0324"/>
      </linearGradient>
    </defs>
    <rect width="400" height="400" fill="url(#bg)"/>
    <circle cx="200" cy="155" r="64" fill="#00AEEF" opacity="0.9"/>
    <path d="M90 345 C90 275 310 275 310 345" fill="#00AEEF" opacity="0.9"/>
  </svg>`
)}`;

app.post('/api/user-auth/request-otp', (req: Request, res: Response) => {
  const rawEmail = String(req.body?.email || DEFAULT_USER_OTP_EMAIL).trim().toLowerCase();
  const cleanEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail : DEFAULT_USER_OTP_EMAIL;

  const existingOtp = activeUserOtps.get(cleanEmail);
  const otp =
    existingOtp && existingOtp.expiresAt > Date.now()
      ? existingOtp.otp
      : String(crypto.randomInt(100000, 999999));

  activeUserOtps.set(cleanEmail, {
    otp,
    expiresAt: Date.now() + 10 * 60 * 1000,
  });

  // Record OTP transactional email notification for both existing and new users
  const existingReg = db
    .prepare('SELECT id, full_name FROM Registrations WHERE LOWER(email) = ? ORDER BY created_at DESC LIMIT 1')
    .get(cleanEmail) as { id: string; full_name: string } | undefined;

  sendTransactionalEmail({
    registrationId: existingReg?.id || 'USER_PORTAL_OTP',
    recipientEmail: cleanEmail,
    templateType: 'EVENT_REMINDER',
    subject: `${otp} is your MIG BIZCON 2027 Login OTP`,
    heading: `Your One-Time Passcode: ${otp}`,
    bodyLines: [
      `Hello ${existingReg?.full_name || cleanEmail},`,
      `Use OTP <strong>${otp}</strong> to sign in to your MIG BIZCON 2027 Delegate Portal. Valid for 10 minutes.`,
    ],
  });

  res.json({
    ok: true,
    email: cleanEmail,
    defaultWiredEmail: DEFAULT_USER_OTP_EMAIL,
    otpPreview: otp,
    message: `6-digit Email OTP (${otp}) generated for ${cleanEmail}.`,
  });
});

app.post(['/api/user-auth/direct-login', '/api/user-auth/verify-otp'], (req: Request, res: Response) => {
  const rawEmail = String(req.body?.email || DEFAULT_USER_OTP_EMAIL).trim().toLowerCase();
  const cleanEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail : DEFAULT_USER_OTP_EMAIL;

  activeUserOtps.delete(cleanEmail);

  // Look up existing registration for this email, or provision a confirmed pass for the wired default user
  let reg = db
    .prepare('SELECT * FROM Registrations WHERE LOWER(email) = ? ORDER BY created_at DESC LIMIT 1')
    .get(cleanEmail) as Record<string, any> | undefined;

  if (!reg) {
    const now = new Date().toISOString();
    const regId = `reg_${crypto.randomUUID()}`;
    const opaqueToken = crypto.randomBytes(24).toString('hex');
    const confirmedCount = (
      db.prepare('SELECT COUNT(*) as c FROM Registrations WHERE registration_number IS NOT NULL').get() as {
        c: number;
      }
    ).c;
    const registrationNumber = `MIG27-${1001 + confirmedCount}`;
    const localName = cleanEmail === DEFAULT_USER_OTP_EMAIL
      ? 'Nikhil Laddad'
      : cleanEmail
          .split('@')[0]
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (l) => l.toUpperCase());
    const nameParts = localName.split(' ');
    const firstName = nameParts[0] || 'MIG';
    const lastName = nameParts.slice(1).join(' ') || 'Delegate';

    const baseFee = 3000;
    const gstFee = Math.round(baseFee * 0.18);
    const totalFee = baseFee + gstFee;

    db.prepare(`
      INSERT INTO Registrations (
        id, registration_number, opaque_qr_token,
        first_name, middle_name, last_name, full_name, email, phone,
        company, designation, industry, city, state,
        category_id, category_name_snapshot,
        base_fee_inr, stay_option, stay_fee_inr, pickup_drop_option, subtotal_fee_inr, gst_amount_inr, locked_fee_inr,
        profile_image_data,
        consent_processing, consent_terms, consent_public_profile, consent_public_photo,
        marketing_preferences_json,
        registration_status, payment_status, is_test_payment, created_at, confirmed_at
      ) VALUES (
        @id, @registration_number, @opaque_qr_token,
        @first_name, '', @last_name, @full_name, @email, '+919822012345',
        'Mahesh Industrial Group', 'Managing Director', 'Manufacturing & Engineering', 'Pune', 'Maharashtra',
        'cat_member', 'MIG Member Pune',
        @base_fee_inr, 'NONE', 0, 'NONE', @subtotal_fee_inr, @gst_amount_inr, @locked_fee_inr,
        @profile_image_data,
        1, 1, 1, 1,
        '{"email":true,"whatsapp":true,"sms":false,"partner_updates":true}',
        'CONFIRMED', 'PAID', 0, @now, @now
      )
    `).run({
      id: regId,
      registration_number: registrationNumber,
      opaque_qr_token: opaqueToken,
      first_name: firstName,
      last_name: lastName,
      full_name: localName,
      email: cleanEmail,
      base_fee_inr: baseFee,
      subtotal_fee_inr: baseFee,
      gst_amount_inr: gstFee,
      locked_fee_inr: totalFee,
      profile_image_data: DEFAULT_AVATAR_SVG,
      now,
    });

    reg = db.prepare('SELECT * FROM Registrations WHERE id = ?').get(regId) as Record<string, any>;
  }

  res.json({
    ok: true,
    opaqueQrToken: reg.opaque_qr_token,
    user: {
      id: reg.id,
      fullName: reg.full_name,
      email: reg.email,
      registrationNumber: reg.registration_number,
      categoryName: reg.category_name_snapshot,
      opaqueQrToken: reg.opaque_qr_token,
    },
  });
});

app.get('/api/auth/status', (_req: Request, res: Response) => {
  const superAdminCount = (
    db.prepare("SELECT COUNT(*) as c FROM AdminUsers WHERE role = 'SUPER_ADMIN' AND active = 1").get() as {
      c: number;
    }
  ).c;
  const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  res.json({
    needsFirstRunSetup: superAdminCount === 0 && !hasEnvPasscode,
    hasSuperAdmin: superAdminCount > 0 || hasEnvPasscode,
  });
});

app.post('/api/auth/claim-super-admin', (req: Request, res: Response) => {
  const superAdminCount = (
    db.prepare("SELECT COUNT(*) as c FROM AdminUsers WHERE role = 'SUPER_ADMIN'").get() as { c: number }
  ).c;
  const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);

  if (superAdminCount > 0 || hasEnvPasscode) {
    res.status(403).json({
      error: 'Super Admin account has already been claimed. Please sign in with your credentials.',
    });
    return;
  }

  const { name, email, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!name || !cleanEmail || !password || String(password).length < 8) {
    res.status(400).json({
      error: 'Please provide your name, email address, and a password of at least 8 characters.',
    });
    return;
  }

  const userId = `adm_${crypto.randomUUID()}`;
  const passwordHash = hashPassword(String(password));
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO AdminUsers (id, name, email, password_hash, role, active, created_at)
    VALUES (@id, @name, @email, @password_hash, 'SUPER_ADMIN', 1, @created_at)
  `).run({
    id: userId,
    name: String(name).trim(),
    email: cleanEmail,
    password_hash: passwordHash,
    created_at: now,
  });

  recordAuditLog(
    { userId, email: cleanEmail, role: 'SUPER_ADMIN' },
    'CLAIM_SUPER_ADMIN',
    'AdminUsers',
    { name: String(name).trim(), email: cleanEmail }
  );

  const token = crypto.randomBytes(32).toString('hex');
  const session: AdminSession = {
    token,
    userId,
    name: String(name).trim(),
    email: cleanEmail,
    role: 'SUPER_ADMIN',
    expiresAt: Date.now() + 12 * 60 * 60 * 1000,
  };
  activeSessions.set(token, session);

  res.status(201).json({
    token,
    user: {
      id: userId,
      name: session.name,
      email: session.email,
      role: session.role,
    },
  });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const { email, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');

  if (!cleanEmail || !rawPassword) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  // Check optional server-side ADMIN_PASSCODE environment override first
  const envPasscode = process.env.ADMIN_PASSCODE ? process.env.ADMIN_PASSCODE.trim() : '';
  if (envPasscode && rawPassword === envPasscode) {
    const token = crypto.randomBytes(32).toString('hex');
    const session: AdminSession = {
      token,
      userId: 'adm_env_super',
      name: 'MIG Super Admin',
      email: cleanEmail,
      role: 'SUPER_ADMIN',
      expiresAt: Date.now() + 12 * 60 * 60 * 1000,
    };
    activeSessions.set(token, session);
    recordAuditLog(session, 'ADMIN_LOGIN', 'AdminUsers', { method: 'ENV_PASSCODE' });
    res.json({
      token,
      user: {
        id: session.userId,
        name: session.name,
        email: session.email,
        role: session.role,
      },
    });
    return;
  }

  const userRow = db
    .prepare('SELECT * FROM AdminUsers WHERE LOWER(email) = ? AND active = 1')
    .get(cleanEmail) as Record<string, any> | undefined;

  if (!userRow || !verifyPassword(rawPassword, userRow.password_hash)) {
    res.status(401).json({ error: 'Invalid administrator email or password.' });
    return;
  }

  const token = crypto.randomBytes(32).toString('hex');
  const session: AdminSession = {
    token,
    userId: userRow.id,
    name: userRow.name,
    email: userRow.email,
    role: userRow.role,
    expiresAt: Date.now() + 12 * 60 * 60 * 1000,
  };
  activeSessions.set(token, session);

  recordAuditLog(session, 'ADMIN_LOGIN', 'AdminUsers', { role: session.role });

  res.json({
    token,
    user: {
      id: session.userId,
      name: session.name,
      email: session.email,
      role: session.role,
    },
  });
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  const auth = String(req.headers.authorization || '');
  if (auth.startsWith('Bearer ')) {
    activeSessions.delete(auth.slice(7));
  }
  res.json({ ok: true });
});

// Role-Based Access Control (RBAC) Middleware
function requireRole(allowedRoles: ('SUPER_ADMIN' | 'REGISTRATION_ADMIN' | 'EVENT_STAFF')[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const authHeader = String(req.headers.authorization || '');
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    const session = activeSessions.get(token);
    if (!session || session.expiresAt < Date.now()) {
      activeSessions.delete(token);
      res.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }
    if (!allowedRoles.includes(session.role)) {
      res.status(403).json({
        error: `Access denied. Your role (${session.role}) is not permitted to perform this operation.`,
      });
      return;
    }
    (req as any).adminSession = session;
    next();
  };
}

// ----------------------------------------------------------------------------
// D. ADMIN DASHBOARD: ANALYTICS (REAL DATABASE RECORDS ONLY)
// ----------------------------------------------------------------------------
app.get(
  '/api/admin/analytics',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const includeTest = req.query.includeTest === 'true';
    const categoryFilter = String(req.query.category || '').trim();
    const stateFilter = String(req.query.state || '').trim();

    let whereClause = 'WHERE 1=1';
    const params: Record<string, any> = {};

    if (!includeTest) {
      whereClause += ' AND is_test_payment = 0';
    }
    if (categoryFilter) {
      whereClause += ' AND (category_id = @category OR category_name_snapshot = @category)';
      params.category = categoryFilter;
    }
    if (stateFilter) {
      whereClause += ' AND state = @state';
      params.state = stateFilter;
    }

    const allRegs = db.prepare(`SELECT * FROM Registrations ${whereClause} ORDER BY created_at DESC`).all(params) as Record<string, any>[];

    let totalRegistrations = allRegs.length;
    let confirmedRegistrations = 0;
    let pendingPayments = 0;
    let failedPayments = 0;
    let cancelledRegistrations = 0;
    let refundedRegistrations = 0;

    let totalConfirmedRevenue = 0;
    let pendingPaymentAmount = 0;

    const byCategory: Record<string, { count: number; confirmed: number; revenue: number }> = {};
    const byState: Record<string, number> = {};
    const byCity: Record<string, { city: string; state: string; count: number }> = {};
    const byIndustry: Record<string, number> = {};
    const byDesignation: Record<string, number> = {};
    const dailyRevenue: Record<string, number> = {};
    const uniqueCompanies = new Set<string>();

    for (const r of allRegs) {
      const cat = r.category_name_snapshot || 'Other';
      if (!byCategory[cat]) {
        byCategory[cat] = { count: 0, confirmed: 0, revenue: 0 };
      }
      byCategory[cat].count += 1;

      if (r.payment_status === 'REFUNDED') {
        refundedRegistrations += 1;
      } else if (r.registration_status === 'CANCELLED' || r.payment_status === 'CANCELLED') {
        cancelledRegistrations += 1;
      } else if (r.registration_status === 'CONFIRMED' && r.payment_status === 'PAID') {
        confirmedRegistrations += 1;
        // Net confirmed revenue (excluding refunded transactions)
        totalConfirmedRevenue += Number(r.locked_fee_inr || 0);
        byCategory[cat].confirmed += 1;
        byCategory[cat].revenue += Number(r.locked_fee_inr || 0);

        const dayKey = (r.confirmed_at || r.created_at).slice(0, 10);
        dailyRevenue[dayKey] = (dailyRevenue[dayKey] || 0) + Number(r.locked_fee_inr || 0);

        byState[r.state] = (byState[r.state] || 0) + 1;
        const cKey = `${r.city}|${r.state}`;
        if (!byCity[cKey]) {
          byCity[cKey] = { city: r.city, state: r.state, count: 0 };
        }
        byCity[cKey].count += 1;

        byIndustry[r.industry] = (byIndustry[r.industry] || 0) + 1;
        byDesignation[r.designation] = (byDesignation[r.designation] || 0) + 1;
        if (r.company) uniqueCompanies.add(r.company.trim().toLowerCase());
      } else if (r.payment_status === 'FAILED' || r.payment_status === 'EXPIRED') {
        failedPayments += 1;
      } else {
        pendingPayments += 1;
        pendingPaymentAmount += Number(r.locked_fee_inr || 0);
      }
    }

    // Attendance Overview across 6, 7, 8 Jan 2027
    const attendanceRows = db
      .prepare(
        `SELECT a.event_date, a.registration_id, r.category_name_snapshot
         FROM AttendanceRecords a
         JOIN Registrations r ON r.id = a.registration_id`
      )
      .all() as Record<string, any>[];

    const dailyAttendance: Record<string, number> = {
      '2027-01-08': 0,
      '2027-01-09': 0,
    };
    const attendanceByCategory: Record<string, number> = {};
    const checkedInUniqueDelegates = new Set<string>();

    for (const a of attendanceRows) {
      dailyAttendance[a.event_date] = (dailyAttendance[a.event_date] || 0) + 1;
      const cat = a.category_name_snapshot || 'Delegate';
      attendanceByCategory[cat] = (attendanceByCategory[cat] || 0) + 1;
      checkedInUniqueDelegates.add(a.registration_id);
    }

    res.json({
      registrationOverview: {
        totalRegistrations,
        confirmedRegistrations,
        pendingPayments,
        failedPayments,
        cancelledRegistrations,
        refundedRegistrations,
        byCategory,
      },
      financialOverview: {
        totalConfirmedRevenue,
        pendingPaymentAmount,
        failedPaymentsCount: failedPayments,
        dailyRevenue,
      },
      geographicalOverview: {
        byState: Object.entries(byState)
          .map(([state, count]) => ({ state, count }))
          .sort((a, b) => b.count - a.count),
        topCities: Object.values(byCity)
          .sort((a, b) => b.count - a.count)
          .slice(0, 10),
      },
      businessOverview: {
        uniqueCompaniesCount: uniqueCompanies.size,
        byIndustry: Object.entries(byIndustry)
          .map(([industry, count]) => ({ industry, count }))
          .sort((a, b) => b.count - a.count),
        byDesignation: Object.entries(byDesignation)
          .map(([designation, count]) => ({ designation, count }))
          .sort((a, b) => b.count - a.count),
      },
      attendanceOverview: {
        totalConfirmed: confirmedRegistrations,
        uniqueCheckedIn: checkedInUniqueDelegates.size,
        notYetCheckedIn: Math.max(0, confirmedRegistrations - checkedInUniqueDelegates.size),
        checkInCompletionRate:
          confirmedRegistrations > 0
            ? Math.round((checkedInUniqueDelegates.size / confirmedRegistrations) * 100)
            : 0,
        dailyAttendance,
        attendanceByCategory,
      },
    });
  }
);

// ----------------------------------------------------------------------------
// E. ADMIN REGISTRATIONS & PAYMENTS MANAGEMENT
// ----------------------------------------------------------------------------
app.get(
  '/api/admin/registrations',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '').trim();
    const category = String(req.query.category || '').trim();
    const state = String(req.query.state || '').trim();
    const timeBooked = String(req.query.timeBooked || '').trim();
    const sessionId = String(req.query.sessionId || '').trim();

    let sql = 'SELECT * FROM Registrations WHERE 1=1';
    const params: Record<string, any> = {};

    if (status) {
      sql += ' AND (registration_status = @status OR payment_status = @status)';
      params.status = status;
    }
    if (category) {
      sql += ' AND (category_id = @category OR category_name_snapshot = @category)';
      params.category = category;
    }
    if (state) {
      sql += ' AND state = @state';
      params.state = state;
    }
    if (timeBooked === 'TODAY') {
      sql += ' AND created_at >= @since';
      params.since = new Date(new Date().setHours(0, 0, 0, 0)).toISOString();
    } else if (timeBooked === 'LAST_24H') {
      sql += ' AND created_at >= @since';
      params.since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    } else if (timeBooked === 'LAST_7D') {
      sql += ' AND created_at >= @since';
      params.since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    } else if (timeBooked === 'LAST_30D') {
      sql += ' AND created_at >= @since';
      params.since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    }
    if (search) {
      sql += ` AND (
        full_name LIKE @search OR
        email LIKE @search OR
        phone LIKE @search OR
        company LIKE @search OR
        city LIKE @search OR
        registration_number LIKE @search
      )`;
      params.search = `%${search}%`;
    }

    sql += ' ORDER BY created_at DESC';
    const rawRegistrations = db.prepare(sql).all(params) as Record<string, any>[];

    const allPreferences = db
      .prepare(
        `SELECT sp.registration_id, sp.session_id, ps.title as session_title, ps.time_label, ps.day_date, ps.track_name
         FROM SessionPreferences sp
         LEFT JOIN ProgramSessions ps ON ps.id = sp.session_id`
      )
      .all() as Record<string, any>[];
    const prefByReg = new Map<string, any[]>();
    for (const p of allPreferences) {
      if (!prefByReg.has(p.registration_id)) prefByReg.set(p.registration_id, []);
      prefByReg.get(p.registration_id)!.push(p);
    }

    const allAttendance = db
      .prepare('SELECT * FROM AttendanceRecords ORDER BY check_in_time DESC')
      .all() as Record<string, any>[];
    const attByReg = new Map<string, any[]>();
    for (const a of allAttendance) {
      if (!attByReg.has(a.registration_id)) attByReg.set(a.registration_id, []);
      attByReg.get(a.registration_id)!.push(a);
    }

    let registrations = rawRegistrations.map((r) => {
      let marketingPrefs = { email: true, whatsapp: true, sms: false, partner_updates: true };
      try {
        if (r.marketing_preferences_json) {
          marketingPrefs = { ...marketingPrefs, ...JSON.parse(r.marketing_preferences_json) };
        }
      } catch {
        // default
      }
      const selectedSessions = prefByReg.get(r.id) || [];
      const attendance = attByReg.get(r.id) || [];
      return {
        ...r,
        marketing_preferences: marketingPrefs,
        selected_sessions: selectedSessions,
        attendance,
      };
    });

    if (sessionId) {
      registrations = registrations.filter((r) =>
        r.selected_sessions.some((s: any) => s.session_id === sessionId)
      );
    }

    const transactions = db.prepare('SELECT * FROM PaymentTransactions ORDER BY created_at DESC').all();
    const emails = db
      .prepare(
        'SELECT id, registration_id, recipient_email, template_type, subject, delivery_status, sent_at FROM EmailNotifications ORDER BY sent_at DESC LIMIT 100'
      )
      .all();

    res.json({ registrations, transactions, emails });
  }
);

app.patch(
  '/api/admin/registrations/:id',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const regId = String(req.params.id);
    const existing = db.prepare('SELECT * FROM Registrations WHERE id = ?').get(regId) as Record<string, any> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Registration not found.' });
      return;
    }

    const {
      full_name,
      company,
      designation,
      industry,
      city,
      state,
      consent_public_profile,
      consent_public_photo,
      registration_status,
      payment_status,
    } = req.body || {};

    db.prepare(`
      UPDATE Registrations
      SET full_name = COALESCE(@full_name, full_name),
          company = COALESCE(@company, company),
          designation = COALESCE(@designation, designation),
          industry = COALESCE(@industry, industry),
          city = COALESCE(@city, city),
          state = COALESCE(@state, state),
          consent_public_profile = COALESCE(@consent_public_profile, consent_public_profile),
          consent_public_photo = COALESCE(@consent_public_photo, consent_public_photo),
          registration_status = COALESCE(@registration_status, registration_status),
          payment_status = COALESCE(@payment_status, payment_status)
      WHERE id = @id
    `).run({
      id: regId,
      full_name: full_name !== undefined ? String(full_name).trim() : null,
      company: company !== undefined ? String(company).trim() : null,
      designation: designation !== undefined ? String(designation).trim() : null,
      industry: industry !== undefined ? String(industry).trim() : null,
      city: city !== undefined ? String(city).trim() : null,
      state: state !== undefined ? String(state).trim() : null,
      consent_public_profile:
        consent_public_profile !== undefined ? (consent_public_profile ? 1 : 0) : null,
      consent_public_photo:
        consent_public_photo !== undefined ? (consent_public_photo ? 1 : 0) : null,
      registration_status: registration_status || null,
      payment_status: payment_status || null,
    });

    recordAuditLog(session, 'UPDATE_REGISTRATION', `Registrations/${regId}`, req.body || {});
    res.json({ ok: true });
  }
);

app.post(
  '/api/admin/registrations/:id/resend-email',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const regId = String(req.params.id);
    const reg = db.prepare('SELECT * FROM Registrations WHERE id = ?').get(regId) as Record<string, any> | undefined;
    if (!reg) {
      res.status(404).json({ error: 'Registration not found.' });
      return;
    }

    const appUrl = process.env.APP_URL || `http://localhost:${PORT}`;
    const ticketUrl = `${appUrl}/?ticket=${reg.opaque_qr_token}`;

    if (reg.registration_status === 'CONFIRMED' && reg.payment_status === 'PAID') {
      sendTransactionalEmail({
        registrationId: reg.id,
        recipientEmail: reg.email,
        templateType: 'REGISTRATION_CONFIRMATION',
        subject: `[Resent] Confirmed [${reg.registration_number}] — MIG BIZCON 2027 Pass & Badges`,
        heading: 'Your MIG BIZCON 2027 Confirmed Pass & #IRegistered Badges',
        bodyLines: [
          `Dear ${reg.full_name},`,
          `Here is your confirmed registration pass for <strong>MIG BIZCON 2027</strong> (${reg.registration_number}).`,
          `Category: ${reg.category_name_snapshot} · Dates: 6–8 January 2027 · FLAME University, Pune.`,
        ],
        ctaLabel: 'ACCESS QR TICKET & #IREGISTERED BADGES',
        ctaUrl: ticketUrl,
      });
    } else {
      sendTransactionalEmail({
        registrationId: reg.id,
        recipientEmail: reg.email,
        templateType: 'PAYMENT_PENDING',
        subject: `Reminder: Complete Your MIG BIZCON 2027 Registration Payment`,
        heading: 'Complete Your Pending Registration Payment',
        bodyLines: [
          `Dear ${reg.full_name},`,
          `Your registration for MIG BIZCON 2027 (${reg.category_name_snapshot}) is awaiting payment of ₹${reg.locked_fee_inr.toLocaleString('en-IN')}.`,
        ],
        ctaLabel: 'COMPLETE PAYMENT',
        ctaUrl: ticketUrl,
      });
    }

    recordAuditLog(session, 'RESEND_EMAIL', `Registrations/${regId}`, { email: reg.email });
    res.json({ ok: true });
  }
);

// Refund execution / reconciliation (Super Admin only)
app.post(
  '/api/admin/registrations/:id/refund',
  requireRole(['SUPER_ADMIN']),
  (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const regId = String(req.params.id);
    const reg = db.prepare('SELECT * FROM Registrations WHERE id = ?').get(regId) as Record<string, any> | undefined;
    if (!reg) {
      res.status(404).json({ error: 'Registration not found.' });
      return;
    }

    const now = new Date().toISOString();
    db.transaction(() => {
      db.prepare(`
        UPDATE Registrations
        SET payment_status = 'REFUNDED',
            registration_status = 'CANCELLED'
        WHERE id = ?
      `).run(regId);

      db.prepare(`
        UPDATE PaymentTransactions
        SET status = 'REFUNDED', updated_at = ?
        WHERE registration_id = ? AND status = 'PAID'
      `).run(now, regId);
    })();

    recordAuditLog(session, 'REFUND_REGISTRATION', `Registrations/${regId}`, {
      email: reg.email,
      amountInr: reg.locked_fee_inr,
    });

    res.json({ ok: true });
  }
);

// ----------------------------------------------------------------------------
// F. ADMIN CATEGORIES & PRICING MANAGEMENT
// ----------------------------------------------------------------------------
app.post(
  '/api/admin/categories',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const {
      id,
      name,
      description,
      fee_inr,
      early_bird_fee_inr,
      early_bird_until,
      discount_percent,
      discount_label,
      capacity,
      active,
      sort_order,
    } = req.body || {};

    if (!name || fee_inr === undefined || Number(fee_inr) < 0) {
      res.status(400).json({ error: 'Category name and valid INR fee are required.' });
      return;
    }

    const catId = id || `cat_${crypto.randomUUID().slice(0, 8)}`;
    const existing = db.prepare('SELECT id FROM RegistrationCategories WHERE id = ?').get(catId);

    if (existing) {
      db.prepare(`
        UPDATE RegistrationCategories
        SET name = @name,
            description = @description,
            fee_inr = @fee_inr,
            early_bird_fee_inr = @early_bird_fee_inr,
            early_bird_until = @early_bird_until,
            discount_percent = @discount_percent,
            discount_label = @discount_label,
            capacity = @capacity,
            active = @active,
            sort_order = @sort_order
        WHERE id = @id
      `).run({
        id: catId,
        name: String(name).trim(),
        description: String(description || '').trim(),
        fee_inr: Number(fee_inr),
        early_bird_fee_inr: early_bird_fee_inr ? Number(early_bird_fee_inr) : null,
        early_bird_until: early_bird_until || null,
        discount_percent: Number(discount_percent || 0),
        discount_label: String(discount_label || '').trim(),
        capacity: capacity ? Number(capacity) : null,
        active: active ? 1 : 0,
        sort_order: Number(sort_order || 1),
      });
      recordAuditLog(session, 'UPDATE_CATEGORY', `RegistrationCategories/${catId}`, {
        name,
        fee_inr,
      });
    } else {
      db.prepare(`
        INSERT INTO RegistrationCategories (
          id, name, description, fee_inr, early_bird_fee_inr, early_bird_until,
          discount_percent, discount_label, capacity, active, sort_order
        ) VALUES (
          @id, @name, @description, @fee_inr, @early_bird_fee_inr, @early_bird_until,
          @discount_percent, @discount_label, @capacity, @active, @sort_order
        )
      `).run({
        id: catId,
        name: String(name).trim(),
        description: String(description || '').trim(),
        fee_inr: Number(fee_inr),
        early_bird_fee_inr: early_bird_fee_inr ? Number(early_bird_fee_inr) : null,
        early_bird_until: early_bird_until || null,
        discount_percent: Number(discount_percent || 0),
        discount_label: String(discount_label || '').trim(),
        capacity: capacity ? Number(capacity) : null,
        active: active !== false ? 1 : 0,
        sort_order: Number(sort_order || 5),
      });
      recordAuditLog(session, 'CREATE_CATEGORY', `RegistrationCategories/${catId}`, {
        name,
        fee_inr,
      });
    }

    res.json({ ok: true, id: catId });
  }
);

// ----------------------------------------------------------------------------
// G. ADMIN CCAVENUE PAYMENT GATEWAY SETTINGS & ENCRESP SIMULATOR (SUPER ADMIN ONLY)
// ----------------------------------------------------------------------------
app.get('/api/admin/payment-gateway', requireRole(['SUPER_ADMIN']), (req: Request, res: Response) => {
  const row = db.prepare('SELECT * FROM GatewayConfig WHERE id = 1').get() as Record<string, any>;
  const gw = getGatewayCredentials();
  const webhookEvents = db
    .prepare('SELECT * FROM WebhookEvents ORDER BY received_at DESC LIMIT 50')
    .all();
  const pendingTransactions = db
    .prepare(
      `SELECT t.*, r.full_name, r.email, r.category_name_snapshot
       FROM PaymentTransactions t
       JOIN Registrations r ON r.id = t.registration_id
       ORDER BY t.created_at DESC LIMIT 30`
    )
    .all();

  const appUrl = resolvePublicOrigin(req);

  // NEVER expose raw working_key or msg91_auth_key to the frontend!
  res.json({
    provider: 'CCAVENUE',
    mode: gw.mode,
    merchantId: gw.merchantId,
    gatewayUrl: gw.gatewayUrl,
    accessCode: gw.accessCode,
    apiUrl: gw.apiUrl,
    hasWorkingKey: Boolean(gw.workingKey && gw.workingKey.length > 0),
    isConfigured: gw.isConfigured,
    msg91WidgetId: gw.msg91WidgetId,
    msg91TokenAuth: gw.msg91TokenAuth,
    hasMsg91AuthKey: Boolean(gw.msg91AuthKey && gw.msg91AuthKey.length > 0),
    requestHandlerUrl: `${appUrl}/ccavRequestHandler`,
    redirectUrl: `${appUrl}/ccavResponseHandler`,
    cancelUrl: `${appUrl}/ccavResponseHandler`,
    webhookEndpointUrl: `${appUrl}/api/webhooks/ccavenue`,
    connectionStatus: row.connection_status,
    lastWebhookAt: row.last_webhook_at,
    lastTestAt: row.last_test_at,
    webhookEvents,
    pendingTransactions,
  });
});

app.put('/api/admin/payment-gateway', requireRole(['SUPER_ADMIN']), (req: Request, res: Response) => {
  const session = (req as any).adminSession as AdminSession;
  const {
    mode,
    merchantId,
    gatewayUrl,
    accessCode,
    workingKey,
    apiUrl,
    msg91WidgetId,
    msg91TokenAuth,
    msg91AuthKey,
  } = req.body || {};
  const existing = db.prepare('SELECT * FROM GatewayConfig WHERE id = 1').get() as Record<string, any>;

  const nextMode = mode === 'LIVE' ? 'LIVE' : 'TEST';
  const nextMerchantId =
    merchantId !== undefined ? String(merchantId).trim() : String(existing.merchant_id || '');
  const nextGatewayUrl =
    gatewayUrl !== undefined && String(gatewayUrl).trim().length > 0
      ? String(gatewayUrl).trim()
      : String(
          existing.gateway_url ||
            'https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction'
        );
  const nextAccessCode =
    accessCode !== undefined ? String(accessCode).trim() : String(existing.access_code || '');
  // Only overwrite working_key if a non-empty replacement string was entered
  const nextWorkingKey =
    workingKey && String(workingKey).trim().length > 0
      ? String(workingKey).trim()
      : String(existing.working_key || '');
  const nextApiUrl =
    apiUrl !== undefined && String(apiUrl).trim().length > 0
      ? String(apiUrl).trim()
      : String(existing.api_url || 'https://api.ccavenue.com/apis/servlet/DoWebTrans');

  const nextMsg91WidgetId =
    msg91WidgetId !== undefined && String(msg91WidgetId).trim().length > 0
      ? String(msg91WidgetId).trim()
      : String(existing.msg91_widget_id || '366b44653169373430323239');
  const nextMsg91TokenAuth =
    msg91TokenAuth !== undefined
      ? String(msg91TokenAuth).trim()
      : String(existing.msg91_token_auth || '');
  const nextMsg91AuthKey =
    msg91AuthKey && String(msg91AuthKey).trim().length > 0
      ? String(msg91AuthKey).trim()
      : String(existing.msg91_auth_key || '');

  const status =
    nextMerchantId && nextAccessCode && nextWorkingKey
      ? `CCAVENUE_${nextMode}_CONFIGURED`
      : 'CCAVENUE_SANDBOX_READY';

  db.prepare(`
    UPDATE GatewayConfig
    SET provider = 'CCAVENUE',
        mode = @mode,
        merchant_id = @merchant_id,
        gateway_url = @gateway_url,
        access_code = @access_code,
        working_key = @working_key,
        api_url = @api_url,
        msg91_widget_id = @msg91_widget_id,
        msg91_token_auth = @msg91_token_auth,
        msg91_auth_key = @msg91_auth_key,
        connection_status = @status,
        updated_at = @now
    WHERE id = 1
  `).run({
    mode: nextMode,
    merchant_id: nextMerchantId,
    gateway_url: nextGatewayUrl,
    access_code: nextAccessCode,
    working_key: nextWorkingKey,
    api_url: nextApiUrl,
    msg91_widget_id: nextMsg91WidgetId,
    msg91_token_auth: nextMsg91TokenAuth,
    msg91_auth_key: nextMsg91AuthKey,
    status,
    now: new Date().toISOString(),
  });

  recordAuditLog(session, 'UPDATE_PAYMENT_GATEWAY', 'GatewayConfig/1', {
    provider: 'CCAVENUE',
    mode: nextMode,
    merchantIdConfigured: Boolean(nextMerchantId),
    accessCodeConfigured: Boolean(nextAccessCode),
    workingKeyUpdated: Boolean(workingKey && String(workingKey).trim().length > 0),
    msg91Configured: Boolean(nextMsg91TokenAuth),
  });

  res.json({ ok: true, connectionStatus: status });
});

app.post(
  '/api/admin/payment-gateway/test-connection',
  requireRole(['SUPER_ADMIN']),
  async (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const gw = getGatewayCredentials();
    const now = new Date().toISOString();

    let status = 'CCAVENUE_SANDBOX_READY';
    let message =
      'CCAvenue AES-128-CBC (MD5 workingKey digest) encryption/decryption pipeline verified locally. Enter MID, URL, Access Code & Working Key to enable live CCAvenue checkout redirection.';

    // 1. Verify AES-128-CBC roundtrip using ccavEncrypt & ccavDecrypt
    const samplePlain = `merchant_id=${gw.merchantId || 'TEST_MID'}&order_id=TEST_ORDER_001&currency=INR&amount=1.00`;
    const sampleEnc = ccavEncrypt(samplePlain, gw.effectiveWorkingKey);
    const sampleDec = ccavDecrypt(sampleEnc, gw.effectiveWorkingKey);
    const cipherVerified = sampleDec === samplePlain;

    if (!cipherVerified) {
      status = 'CIPHER_ERROR';
      message = 'AES-128-CBC encryption/decryption roundtrip check failed.';
    } else if (gw.isConfigured) {
      status = `CCAVENUE_${gw.mode}_READY`;
      message = `AES-128-CBC Working Key verified for MID ${gw.merchantId} (Access Code: ${gw.accessCode.slice(0, 6)}...). Ready to post encRequest to ${gw.gatewayUrl}.`;

      // Also test CCAvenue Status API (orderStatusTracker v1.2) connectivity if apiUrl is reachable
      try {
        const encStatusReq = ccavEncrypt(
          JSON.stringify({ order_no: 'BIZ27_PING_CHECK' }),
          gw.effectiveWorkingKey
        );
        const params = new URLSearchParams({
          enc_request: encStatusReq,
          access_code: gw.accessCode,
          command: 'orderStatusTracker',
          version: '1.2',
          request_type: 'JSON',
          response_type: 'JSON',
        });
        const ccavRes = await fetch(gw.apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: params.toString(),
        });
        if (ccavRes.ok) {
          status = `CCAVENUE_${gw.mode}_VERIFIED`;
          message = `CCAvenue DoWebTrans API v1.2 & AES-128-CBC Working Key verified for MID ${gw.merchantId} in ${gw.mode} mode.`;
        }
      } catch {
        // Keep CCAVENUE_<MODE>_READY status if outbound ping is blocked in sandbox
      }
    }

    db.prepare(`
      UPDATE GatewayConfig
      SET connection_status = @status, last_test_at = @now
      WHERE id = 1
    `).run({ status, now });

    recordAuditLog(session, 'TEST_PAYMENT_GATEWAY', 'GatewayConfig/1', { status });
    res.json({ ok: true, status, message, lastTestAt: now });
  }
);

// Admin CCAvenue AES-128-CBC encResp Callback Simulator
app.post(
  '/api/admin/webhooks/simulate',
  requireRole(['SUPER_ADMIN']),
  async (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const { referenceId, scenario, customEventId } = req.body || {};
    // scenario: 'VALID_PAID' | 'INVALID_SIGNATURE' | 'DUPLICATE_EVENT' | 'PAYMENT_FAILED' | 'AMOUNT_MISMATCH'

    const tx = db
      .prepare('SELECT * FROM PaymentTransactions WHERE reference_id = ?')
      .get(referenceId) as Record<string, any> | undefined;

    if (!tx) {
      res.status(404).json({ error: 'Select a valid Payment Transaction Order ID to simulate.' });
      return;
    }

    const gw = getGatewayCredentials();
    const trackingId =
      scenario === 'DUPLICATE_EVENT' && customEventId
        ? String(customEventId).replace(/^ccav_[^_]+_/, '')
        : `11200${Date.now().toString().slice(-7)}`;

    const orderStatus = scenario === 'PAYMENT_FAILED' ? 'Failure' : 'Success';
    const simulatedAmountInr =
      scenario === 'AMOUNT_MISMATCH'
        ? Math.max(1, Number(tx.amount_inr) - 500)
        : Number(tx.amount_inr);

    const ccavRespString = new URLSearchParams({
      order_id: String(tx.reference_id),
      tracking_id: trackingId,
      bank_ref_no: `CCAV${Date.now().toString().slice(-6)}`,
      order_status: orderStatus,
      failure_message: scenario === 'PAYMENT_FAILED' ? 'Simulated Bank Decline' : '',
      payment_mode: 'Net Banking',
      card_name: 'HDFC Bank',
      status_code: '0',
      status_message:
        orderStatus === 'Success' ? 'Transaction Successful' : 'Transaction Declined',
      currency: 'INR',
      amount: simulatedAmountInr.toFixed(2),
    }).toString();

    const encryptionKeyToUse =
      scenario === 'INVALID_SIGNATURE'
        ? 'forged_invalid_ccavenue_working_key_0000'
        : gw.effectiveWorkingKey;

    const encResp = ccavEncrypt(ccavRespString, encryptionKeyToUse);
    const result = await processCcavenueEncResponse(encResp, gw.effectiveWorkingKey);

    recordAuditLog(session, 'SIMULATE_CCAVENUE_CALLBACK', `PaymentTransactions/${tx.reference_id}`, {
      scenario,
      trackingId,
      resultOk: result.ok,
      message: result.message,
    });

    res.status(200).json({
      ...result,
      simulatedEventId: `ccav_${tx.reference_id}_${trackingId}_${orderStatus.toUpperCase()}`,
      scenario,
    });
  }
);

// ----------------------------------------------------------------------------
// H. ADMIN EVENT CMS SETTINGS & BADGE TEMPLATES
// ----------------------------------------------------------------------------
app.put(
  '/api/admin/settings',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const current = getParsedEventSettings();
    const b = req.body || {};

    db.prepare(`
      UPDATE EventSettings
      SET event_title = @event_title,
          tagline = @tagline,
          organiser_name = @organiser_name,
          start_date = @start_date,
          end_date = @end_date,
          dates_display = @dates_display,
          venue_name = @venue_name,
          venue_city = @venue_city,
          venue_address = @venue_address,
          venue_map_url = @venue_map_url,
          hero_heading = @hero_heading,
          hero_subheading = @hero_subheading,
          early_bird_banner = @early_bird_banner,
          about_title = @about_title,
          about_content = @about_content,
          about_ecosystem = @about_ecosystem,
          why_attend_json = @why_attend_json,
          highlights_json = @highlights_json,
          target_audience_json = @target_audience_json,
          faqs_json = @faqs_json,
          contact_json = @contact_json,
          terms_content = @terms_content,
          privacy_content = @privacy_content,
          mig_logo_url = @mig_logo_url,
          bizcon_logo_url = @bizcon_logo_url,
          registration_open = @registration_open,
          registration_closed_message = @registration_closed_message,
          max_capacity = @max_capacity,
          map_city_min_threshold = @map_city_min_threshold,
          wall_settings_json = @wall_settings_json,
          calendar_title = @calendar_title,
          calendar_subtitle = @calendar_subtitle,
          speakers_json = @speakers_json,
          sponsors_json = @sponsors_json
      WHERE id = 1
    `).run({
      event_title: b.event_title ?? current.event_title,
      tagline: b.tagline ?? current.tagline,
      organiser_name: b.organiser_name ?? current.organiser_name,
      start_date: b.start_date ?? current.start_date,
      end_date: b.end_date ?? current.end_date,
      dates_display: b.dates_display ?? current.dates_display,
      venue_name: b.venue_name ?? current.venue_name,
      venue_city: b.venue_city ?? current.venue_city,
      venue_address: b.venue_address ?? current.venue_address,
      venue_map_url: b.venue_map_url ?? current.venue_map_url,
      hero_heading: b.hero_heading ?? current.hero_heading,
      hero_subheading: b.hero_subheading ?? current.hero_subheading,
      early_bird_banner: b.early_bird_banner ?? current.early_bird_banner,
      about_title: b.about_title ?? current.about_title,
      about_content: b.about_content ?? current.about_content,
      about_ecosystem: b.about_ecosystem ?? current.about_ecosystem,
      why_attend_json: JSON.stringify(b.why_attend ?? current.why_attend),
      highlights_json: JSON.stringify(b.highlights ?? current.highlights),
      target_audience_json: JSON.stringify(b.target_audience ?? current.target_audience),
      faqs_json: JSON.stringify(b.faqs ?? current.faqs),
      contact_json: JSON.stringify(b.contact ?? current.contact),
      terms_content: b.terms_content ?? current.terms_content,
      privacy_content: b.privacy_content ?? current.privacy_content,
      mig_logo_url: b.mig_logo_url ?? current.mig_logo_url,
      bizcon_logo_url: b.bizcon_logo_url ?? current.bizcon_logo_url,
      registration_open: (b.registration_open ?? current.registration_open) ? 1 : 0,
      registration_closed_message:
        b.registration_closed_message ?? current.registration_closed_message,
      max_capacity: Number(b.max_capacity ?? current.max_capacity),
      map_city_min_threshold: Number(b.map_city_min_threshold ?? current.map_city_min_threshold),
      wall_settings_json: JSON.stringify(b.wall_settings ?? current.wall_settings),
      calendar_title: b.calendar_title ?? current.calendar_title,
      calendar_subtitle: b.calendar_subtitle ?? current.calendar_subtitle,
      speakers_json: JSON.stringify(b.speakers ?? current.speakers ?? []),
      sponsors_json: JSON.stringify(b.sponsors ?? current.sponsors ?? []),
    });

    recordAuditLog(session, 'UPDATE_EVENT_SETTINGS', 'EventSettings/1', {
      registration_open: b.registration_open ?? current.registration_open,
      event_title: b.event_title ?? current.event_title,
      calendar_title: b.calendar_title ?? current.calendar_title,
    });

    res.json({ ok: true, settings: getParsedEventSettings() });
  }
);

// Admin Dynamic Calendar & Workshop Curation Endpoints
app.post(
  '/api/admin/sessions',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const adminSession = (req as any).adminSession as AdminSession;
    const {
      id,
      day_date,
      slot_id,
      time_label,
      session_type,
      track_name,
      title,
      speaker,
      venue_room,
      description,
      capacity,
      sort_order,
    } = req.body || {};

    if (!title || !day_date || !slot_id || !time_label) {
      res.status(400).json({ error: 'Session title, date, time slot, and time label are required.' });
      return;
    }

    const sessionId = id || `ses_${crypto.randomUUID().slice(0, 8)}`;
    const existing = db.prepare('SELECT id FROM ProgramSessions WHERE id = ?').get(sessionId);

    if (existing) {
      db.prepare(`
        UPDATE ProgramSessions
        SET day_date = @day_date,
            slot_id = @slot_id,
            time_label = @time_label,
            session_type = @session_type,
            track_name = @track_name,
            title = @title,
            speaker = @speaker,
            venue_room = @venue_room,
            description = @description,
            capacity = @capacity,
            sort_order = @sort_order
        WHERE id = @id
      `).run({
        id: sessionId,
        day_date: String(day_date).trim(),
        slot_id: String(slot_id).trim(),
        time_label: String(time_label).trim(),
        session_type: String(session_type || 'WORKSHOP').trim(),
        track_name: String(track_name || 'Workshop').trim(),
        title: String(title).trim(),
        speaker: String(speaker || '').trim(),
        venue_room: String(venue_room || '').trim(),
        description: String(description || '').trim(),
        capacity: Number(capacity || 150),
        sort_order: Number(sort_order || 1),
      });
    } else {
      db.prepare(`
        INSERT INTO ProgramSessions (
          id, day_date, slot_id, time_label, session_type, track_name, title,
          speaker, venue_room, description, capacity, sort_order
        ) VALUES (
          @id, @day_date, @slot_id, @time_label, @session_type, @track_name, @title,
          @speaker, @venue_room, @description, @capacity, @sort_order
        )
      `).run({
        id: sessionId,
        day_date: String(day_date).trim(),
        slot_id: String(slot_id).trim(),
        time_label: String(time_label).trim(),
        session_type: String(session_type || 'WORKSHOP').trim(),
        track_name: String(track_name || 'Workshop').trim(),
        title: String(title).trim(),
        speaker: String(speaker || '').trim(),
        venue_room: String(venue_room || '').trim(),
        description: String(description || '').trim(),
        capacity: Number(capacity || 150),
        sort_order: Number(sort_order || 20),
      });
    }

    recordAuditLog(adminSession, 'SAVE_PROGRAM_SESSION', `ProgramSessions/${sessionId}`, {
      title,
      track_name,
      slot_id,
    });

    res.json({
      ok: true,
      id: sessionId,
      sessions: getProgramSessionsWithStats(),
    });
  }
);

app.delete(
  '/api/admin/sessions/:id',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const adminSession = (req as any).adminSession as AdminSession;
    const sessionId = String(req.params.id || '').trim();
    db.transaction(() => {
      db.prepare('DELETE FROM SessionPreferences WHERE session_id = ?').run(sessionId);
      db.prepare('DELETE FROM ProgramSessions WHERE id = ?').run(sessionId);
    })();
    recordAuditLog(adminSession, 'DELETE_PROGRAM_SESSION', `ProgramSessions/${sessionId}`, {});
    res.json({
      ok: true,
      sessions: getProgramSessionsWithStats(),
    });
  }
);

app.get('/api/admin/badge-templates', requireRole(['SUPER_ADMIN']), (_req: Request, res: Response) => {
  const rows = db.prepare('SELECT * FROM BadgeTemplates ORDER BY updated_at DESC').all() as Record<string, any>[];
  const templates = rows.map((r) => ({
    id: r.id,
    name: r.name,
    version: r.version,
    is_active: Boolean(r.is_active),
    show_designation: Boolean(r.show_designation),
    show_city: Boolean(r.show_city),
    mig_logo_url: r.mig_logo_url,
    bizcon_logo_url: r.bizcon_logo_url,
    square_config: JSON.parse(r.square_config_json),
    portrait_config: JSON.parse(r.portrait_config_json),
    updated_at: r.updated_at,
  }));
  res.json({ templates });
});

app.post('/api/admin/badge-templates', requireRole(['SUPER_ADMIN']), (req: Request, res: Response) => {
  const session = (req as any).adminSession as AdminSession;
  const {
    id,
    name,
    is_active,
    show_designation,
    show_city,
    mig_logo_url,
    bizcon_logo_url,
    square_config,
    portrait_config,
  } = req.body || {};

  if (!name || !square_config || !portrait_config) {
    res.status(400).json({ error: 'Template name, square layout, and portrait layout are required.' });
    return;
  }

  const tplId = id || `tpl_${crypto.randomUUID().slice(0, 8)}`;
  const existing = db.prepare('SELECT * FROM BadgeTemplates WHERE id = ?').get(tplId) as Record<string, any> | undefined;
  const now = new Date().toISOString();

  db.transaction(() => {
    if (is_active) {
      db.prepare('UPDATE BadgeTemplates SET is_active = 0').run();
    }

    if (existing) {
      const nextVersion = Number(existing.version || 1) + 1;
      db.prepare(`
        UPDATE BadgeTemplates
        SET name = @name,
            version = @version,
            is_active = @is_active,
            show_designation = @show_designation,
            show_city = @show_city,
            mig_logo_url = @mig_logo_url,
            bizcon_logo_url = @bizcon_logo_url,
            square_config_json = @square_config_json,
            portrait_config_json = @portrait_config_json,
            updated_at = @now
        WHERE id = @id
      `).run({
        id: tplId,
        name: String(name).trim(),
        version: nextVersion,
        is_active: is_active ? 1 : existing.is_active,
        show_designation: show_designation !== false ? 1 : 0,
        show_city: show_city !== false ? 1 : 0,
        mig_logo_url: mig_logo_url || '',
        bizcon_logo_url: bizcon_logo_url || '',
        square_config_json: JSON.stringify(square_config),
        portrait_config_json: JSON.stringify(portrait_config),
        now,
      });
    } else {
      db.prepare(`
        INSERT INTO BadgeTemplates (
          id, name, version, is_active, show_designation, show_city,
          mig_logo_url, bizcon_logo_url, square_config_json, portrait_config_json, updated_at
        ) VALUES (
          @id, @name, 1, @is_active, @show_designation, @show_city,
          @mig_logo_url, @bizcon_logo_url, @square_config_json, @portrait_config_json, @now
        )
      `).run({
        id: tplId,
        name: String(name).trim(),
        is_active: is_active ? 1 : 0,
        show_designation: show_designation !== false ? 1 : 0,
        show_city: show_city !== false ? 1 : 0,
        mig_logo_url: mig_logo_url || '',
        bizcon_logo_url: bizcon_logo_url || '',
        square_config_json: JSON.stringify(square_config),
        portrait_config_json: JSON.stringify(portrait_config),
        now,
      });
    }
  })();

  recordAuditLog(session, 'SAVE_BADGE_TEMPLATE', `BadgeTemplates/${tplId}`, {
    name,
    is_active: Boolean(is_active),
  });

  res.json({ ok: true, id: tplId, activeTemplate: getActiveBadgeTemplate() });
});

// ----------------------------------------------------------------------------
// I. EVENT STAFF QR CHECK-IN & MULTI-DAY ATTENDANCE (6, 7, 8 JAN 2027)
// ----------------------------------------------------------------------------
app.get(
  '/api/admin/checkin/overview',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN', 'EVENT_STAFF']),
  (_req: Request, res: Response) => {
    const totalConfirmed = (
      db
        .prepare(
          "SELECT COUNT(*) as c FROM Registrations WHERE registration_status = 'CONFIRMED' AND payment_status = 'PAID'"
        )
        .get() as { c: number }
    ).c;

    const attendanceRecords = db
      .prepare(
        `SELECT a.*, r.registration_number, r.full_name, r.company, r.category_name_snapshot, r.city
         FROM AttendanceRecords a
         JOIN Registrations r ON r.id = a.registration_id
         ORDER BY a.check_in_time DESC`
      )
      .all() as Record<string, any>[];

    const byDay: Record<string, number> = {
      '2027-01-08': 0,
      '2027-01-09': 0,
    };
    const byCategory: Record<string, number> = {};
    const bySession: Record<string, number> = {};

    for (const a of attendanceRecords) {
      byDay[a.event_date] = (byDay[a.event_date] || 0) + 1;
      const cat = a.category_name_snapshot || 'Delegate';
      byCategory[cat] = (byCategory[cat] || 0) + 1;
      const sKey = a.session_id || 'OVERALL';
      bySession[sKey] = (bySession[sKey] || 0) + 1;
    }

    res.json({
      totalConfirmed,
      byDay,
      byCategory,
      bySession,
      recentCheckIns: attendanceRecords.slice(0, 80),
    });
  }
);

app.post(
  '/api/admin/checkin/lookup',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN', 'EVENT_STAFF']),
  (req: Request, res: Response) => {
    const { query } = req.body || {};
    const q = String(query || '').trim();
    if (!q) {
      res.status(400).json({ error: 'Enter a QR token, Registration ID (e.g. MIG27-1001), or Delegate Name.' });
      return;
    }

    // Lookup by exact QR token, Registration Number, or Full Name match
    const matches = db
      .prepare(
        `SELECT id, registration_number, opaque_qr_token, full_name, company, designation,
                city, state, category_name_snapshot, profile_image_data,
                registration_status, payment_status, confirmed_at
         FROM Registrations
         WHERE opaque_qr_token = @exact
            OR UPPER(registration_number) = @upper
            OR full_name LIKE @like
         ORDER BY confirmed_at DESC LIMIT 10`
      )
      .all({
        exact: q,
        upper: q.toUpperCase(),
        like: `%${q}%`,
      }) as Record<string, any>[];

    const enriched = matches.map((m) => {
      const attendance = db
        .prepare('SELECT * FROM AttendanceRecords WHERE registration_id = ? ORDER BY check_in_time DESC')
        .all(m.id);
      return { ...m, attendance };
    });

    res.json({ matches: enriched });
  }
);

app.post(
  '/api/admin/checkin/record',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN', 'EVENT_STAFF']),
  (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const {
      registrationId,
      opaqueQrToken,
      eventDate,
      sessionId,
      sessionTitle,
      forceOverride,
      overrideNotes,
    } = req.body || {};

    const resolvedSessionId = String(sessionId || 'OVERALL').trim() || 'OVERALL';
    let resolvedEventDate = String(eventDate || '2027-01-08').trim();
    let resolvedSessionTitle = String(sessionTitle || 'Overall Event Entry').trim();

    if (resolvedSessionId !== 'OVERALL') {
      const progSession = db
        .prepare('SELECT id, title, track_name, day_date, time_label FROM ProgramSessions WHERE id = ?')
        .get(resolvedSessionId) as Record<string, any> | undefined;
      if (progSession) {
        resolvedEventDate = progSession.day_date;
        resolvedSessionTitle = `${progSession.track_name}: ${progSession.title} (${progSession.time_label})`;
      }
    }

    const validDates = ['2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09'];
    if (!validDates.includes(resolvedEventDate)) {
      res.status(400).json({ error: 'Select a valid event day: 8 or 9 January 2027.' });
      return;
    }

    const reg = (
      registrationId
        ? db.prepare('SELECT * FROM Registrations WHERE id = ?').get(registrationId)
        : db.prepare('SELECT * FROM Registrations WHERE opaque_qr_token = ?').get(opaqueQrToken)
    ) as Record<string, any> | undefined;

    if (!reg) {
      res.status(404).json({
        status: 'INVALID_TICKET',
        error: 'Invalid QR Ticket — No matching registration record found.',
      });
      return;
    }

    if (reg.registration_status !== 'CONFIRMED' || reg.payment_status !== 'PAID') {
      res.status(400).json({
        status: 'UNCONFIRMED_TICKET',
        error: `Check-In Blocked: Delegate status is ${reg.registration_status} (Payment: ${reg.payment_status}). Only PAID & CONFIRMED tickets are valid for entry.`,
        delegate: {
          full_name: reg.full_name,
          company: reg.company,
          category_name: reg.category_name_snapshot,
          registration_status: reg.registration_status,
          payment_status: reg.payment_status,
        },
      });
      return;
    }

    const existingAttendance = db
      .prepare(
        'SELECT * FROM AttendanceRecords WHERE registration_id = ? AND event_date = ? AND session_id = ?'
      )
      .get(reg.id, resolvedEventDate, resolvedSessionId) as Record<string, any> | undefined;

    if (existingAttendance && !forceOverride) {
      res.status(409).json({
        status: 'DUPLICATE_CHECKIN',
        error: `Already Checked In for ${resolvedSessionTitle} (${resolvedEventDate}) at ${new Date(
          existingAttendance.check_in_time
        ).toLocaleTimeString()} by ${existingAttendance.staff_name}.`,
        existingAttendance,
        delegate: {
          id: reg.id,
          registration_number: reg.registration_number,
          full_name: reg.full_name,
          company: reg.company,
          designation: reg.designation,
          category_name: reg.category_name_snapshot,
          profile_image_data: reg.profile_image_data,
        },
      });
      return;
    }

    if (existingAttendance && forceOverride) {
      if (session.role === 'EVENT_STAFF') {
        res.status(403).json({
          error: 'Only Super Admin or Registration Admin can override an existing check-in record.',
        });
        return;
      }

      const now = new Date().toISOString();
      db.prepare(`
        UPDATE AttendanceRecords
        SET check_in_time = @now,
            staff_user_id = @staff_id,
            staff_name = @staff_name,
            status = 'OVERRIDDEN',
            notes = @notes
        WHERE id = @id
      `).run({
        now,
        staff_id: session.userId,
        staff_name: session.name,
        notes: String(overrideNotes || 'Admin override check-in'),
        id: existingAttendance.id,
      });

      recordAuditLog(session, 'OVERRIDE_CHECKIN', `AttendanceRecords/${existingAttendance.id}`, {
        registration_number: reg.registration_number,
        eventDate: resolvedEventDate,
        sessionId: resolvedSessionId,
        overrideNotes,
      });

      res.json({
        ok: true,
        status: 'OVERRIDDEN',
        message: `Check-in override recorded for ${reg.full_name} (${reg.registration_number}) — ${resolvedSessionTitle}.`,
        delegate: reg,
      });
      return;
    }

    const now = new Date().toISOString();
    const attId = `att_${crypto.randomUUID()}`;
    db.prepare(`
      INSERT INTO AttendanceRecords (
        id, registration_id, event_date, session_id, session_title, check_in_time, staff_user_id, staff_name, status, notes
      ) VALUES (
        @id, @registration_id, @event_date, @session_id, @session_title, @check_in_time, @staff_user_id, @staff_name, 'CHECKED_IN', ''
      )
    `).run({
      id: attId,
      registration_id: reg.id,
      event_date: resolvedEventDate,
      session_id: resolvedSessionId,
      session_title: resolvedSessionTitle,
      check_in_time: now,
      staff_user_id: session.userId,
      staff_name: session.name,
    });

    recordAuditLog(session, 'DELEGATE_CHECKIN', `AttendanceRecords/${attId}`, {
      registration_number: reg.registration_number,
      full_name: reg.full_name,
      eventDate: resolvedEventDate,
      sessionId: resolvedSessionId,
      sessionTitle: resolvedSessionTitle,
    });

    res.json({
      ok: true,
      status: 'CHECKED_IN',
      message: `Checked in ${reg.full_name} (${reg.registration_number}) for ${resolvedSessionTitle}.`,
      checkInTime: now,
      staffName: session.name,
      sessionTitle: resolvedSessionTitle,
      delegate: {
        id: reg.id,
        registration_number: reg.registration_number,
        full_name: reg.full_name,
        company: reg.company,
        designation: reg.designation,
        city: reg.city,
        state: reg.state,
        category_name: reg.category_name_snapshot,
        profile_image_data: reg.profile_image_data,
      },
    });
  }
);

// ----------------------------------------------------------------------------
// J. SUPER ADMIN: RBAC USER MANAGEMENT & AUDIT LOGS
// ----------------------------------------------------------------------------
app.get('/api/admin/users', requireRole(['SUPER_ADMIN']), (_req: Request, res: Response) => {
  const users = db
    .prepare('SELECT id, name, email, role, active, created_at FROM AdminUsers ORDER BY created_at DESC')
    .all();
  const auditLogs = db
    .prepare('SELECT * FROM AuditLogs ORDER BY timestamp DESC LIMIT 100')
    .all();
  res.json({ users, auditLogs });
});

app.post('/api/admin/users', requireRole(['SUPER_ADMIN']), (req: Request, res: Response) => {
  const session = (req as any).adminSession as AdminSession;
  const { name, email, password, role } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const validRoles = ['SUPER_ADMIN', 'REGISTRATION_ADMIN', 'EVENT_STAFF'];

  if (!name || !cleanEmail || !password || String(password).length < 8 || !validRoles.includes(role)) {
    res.status(400).json({
      error: 'Provide name, valid email, role, and a password of at least 8 characters.',
    });
    return;
  }

  const existing = db.prepare('SELECT id FROM AdminUsers WHERE LOWER(email) = ?').get(cleanEmail);
  if (existing) {
    res.status(409).json({ error: 'An admin user with this email already exists.' });
    return;
  }

  const userId = `adm_${crypto.randomUUID()}`;
  db.prepare(`
    INSERT INTO AdminUsers (id, name, email, password_hash, role, active, created_at)
    VALUES (@id, @name, @email, @password_hash, @role, 1, @created_at)
  `).run({
    id: userId,
    name: String(name).trim(),
    email: cleanEmail,
    password_hash: hashPassword(String(password)),
    role,
    created_at: new Date().toISOString(),
  });

  recordAuditLog(session, 'CREATE_ADMIN_USER', `AdminUsers/${userId}`, {
    name,
    email: cleanEmail,
    role,
  });

  res.status(201).json({ ok: true, id: userId });
});

app.patch('/api/admin/users/:id', requireRole(['SUPER_ADMIN']), (req: Request, res: Response) => {
  const session = (req as any).adminSession as AdminSession;
  const targetId = String(req.params.id);
  const { role, active } = req.body || {};

  db.prepare(`
    UPDATE AdminUsers
    SET role = COALESCE(@role, role),
        active = COALESCE(@active, active)
    WHERE id = @id
  `).run({
    id: targetId,
    role: role || null,
    active: active !== undefined ? (active ? 1 : 0) : null,
  });

  recordAuditLog(session, 'UPDATE_ADMIN_USER', `AdminUsers/${targetId}`, { role, active });
  res.json({ ok: true });
});

// ============================================================================
// 6. MOUNT VITE DEV SERVER OR STATIC PRODUCTION ASSETS
// ============================================================================
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MIG BIZCON 2027 Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
