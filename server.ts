import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import Database from 'better-sqlite3';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import os from 'os';
import tls from 'tls';
import QRCode from 'qrcode';
import dotenv from 'dotenv';
import { INITIAL_BADGE_TEMPLATE } from './src/data/defaultBadgeTemplate.ts';
import { renderPassPng, renderPassJpeg, jpegToPdf } from './server/passRenderer.ts';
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
  ['wants_gst_invoice', 'INTEGER NOT NULL DEFAULT 0'],
  ['billing_address', "TEXT NOT NULL DEFAULT ''"],
  ['company_legal_name', "TEXT NOT NULL DEFAULT ''"],
  ['gst_prompt_answered', 'INTEGER NOT NULL DEFAULT 0'],
  ['gst_invoice_downloaded', 'INTEGER NOT NULL DEFAULT 0'],
  ['pass_email_sent', 'INTEGER NOT NULL DEFAULT 0'],
  ['last_payment_reminder_at', "TEXT NOT NULL DEFAULT ''"],
  ['group_booking_id', "TEXT NOT NULL DEFAULT ''"],
  ['interested_business_expo', 'INTEGER NOT NULL DEFAULT 0'],
  ['expo_stall_status', "TEXT NOT NULL DEFAULT 'NONE'"],
  ['expo_requested_at', "TEXT NOT NULL DEFAULT ''"],
  ['expo_decided_at', "TEXT NOT NULL DEFAULT ''"],
  ['is_mig_member', 'INTEGER NOT NULL DEFAULT 0'],
  ['interested_mig_national_membership', 'INTEGER NOT NULL DEFAULT 0'],
  ['referral_code', "TEXT NOT NULL DEFAULT ''"],
  ['referral_member_name', "TEXT NOT NULL DEFAULT ''"],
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

// One-time photo replacements for specific attendees
const ONE_TIME_PHOTO_OVERRIDES = [
  { regNo: 'MIG27-1120', action: 'PHOTO_OVERRIDE_MIG27_1120', file: 'public/assets/mig27-1120.jpg' },
  { regNo: 'MIG27-1063', action: 'PHOTO_OVERRIDE_MIG27_1063', file: 'public/assets/mig27-1063.jpg' },
];
for (const override of ONE_TIME_PHOTO_OVERRIDES) {
  try {
    const alreadyUpdated = db
      .prepare('SELECT 1 FROM AuditLogs WHERE action = ? LIMIT 1')
      .get(override.action);
    if (!alreadyUpdated) {
      const photoPath = path.resolve(process.cwd(), override.file);
      if (fs.existsSync(photoPath)) {
        const targetReg = db
          .prepare('SELECT id FROM Registrations WHERE UPPER(TRIM(registration_number)) = ?')
          .get(override.regNo) as { id: string } | undefined;
        if (targetReg) {
          const photoBase64 = `data:image/jpeg;base64,${fs.readFileSync(photoPath).toString('base64')}`;
          db.prepare('UPDATE Registrations SET profile_image_data = ? WHERE id = ?').run(
            photoBase64,
            targetReg.id
          );
          db.prepare(`
            INSERT INTO AuditLogs (id, user_id, user_email, user_role, action, entity_modified, timestamp, details_json)
            VALUES (?, 'system', 'system@migindia.org', 'SUPER_ADMIN', ?, ?, ?, ?)
          `).run(
            `aud_${crypto.randomUUID()}`,
            override.action,
            `Registrations:${targetReg.id}`,
            new Date().toISOString(),
            JSON.stringify({ registration_number: override.regNo, source: override.file })
          );
        }
      }
    }
  } catch (err) {
    console.error(`Failed one-time photo update for ${override.regNo}:`, err);
  }
}

db.exec(`
  CREATE TABLE IF NOT EXISTS PageViews (
    id TEXT PRIMARY KEY,
    path TEXT NOT NULL,
    session_id TEXT NOT NULL DEFAULT '',
    referrer TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_pageviews_created ON PageViews(created_at);

  CREATE TABLE IF NOT EXISTS GroupBookings (
    id TEXT PRIMARY KEY,
    link_token TEXT UNIQUE NOT NULL,
    group_name TEXT NOT NULL,
    booker_name TEXT NOT NULL,
    booker_phone TEXT NOT NULL,
    booker_email TEXT NOT NULL,
    member_count INTEGER NOT NULL DEFAULT 0,
    base_per_member_inr INTEGER NOT NULL DEFAULT 6000,
    discount_percent INTEGER NOT NULL DEFAULT 0,
    slashed_per_member_inr INTEGER NOT NULL DEFAULT 6000,
    subtotal_inr INTEGER NOT NULL DEFAULT 0,
    gst_amount_inr INTEGER NOT NULL DEFAULT 0,
    total_payable_inr INTEGER NOT NULL DEFAULT 0,
    payment_status TEXT NOT NULL DEFAULT 'UNPAID',
    ccavenue_order_id TEXT NOT NULL DEFAULT '',
    ccavenue_tracking_id TEXT NOT NULL DEFAULT '',
    portal_username TEXT NOT NULL DEFAULT '',
    portal_password TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    paid_at TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS ReferralCodes (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    code TEXT UNIQUE NOT NULL,
    max_redemptions INTEGER NOT NULL DEFAULT 10,
    discount_percent REAL NOT NULL DEFAULT 0,
    discount_amount_inr INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS VmConfig (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    config_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS VmApplications (
    id TEXT PRIMARY KEY,
    application_ref TEXT UNIQUE NOT NULL,
    section_key TEXT NOT NULL,
    section_label TEXT NOT NULL,
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL,
    city TEXT NOT NULL,
    venture_name TEXT NOT NULL,
    website_or_linkedin TEXT NOT NULL DEFAULT '',
    current_role TEXT NOT NULL,
    media_link TEXT NOT NULL DEFAULT '',
    attachment_name TEXT NOT NULL DEFAULT '',
    attachment_path TEXT NOT NULL DEFAULT '',
    attachment_mime TEXT NOT NULL DEFAULT '',
    answers_json TEXT NOT NULL,
    screening_status TEXT NOT NULL DEFAULT 'SUBMITTED',
    screening_notes TEXT NOT NULL DEFAULT '',
    screened_by TEXT NOT NULL DEFAULT '',
    screened_at TEXT NOT NULL DEFAULT '',
    registration_id TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS MigMembers (
    id TEXT PRIMARY KEY,
    sr_no TEXT NOT NULL DEFAULT '',
    membership_no TEXT NOT NULL UNIQUE,
    first_name TEXT NOT NULL DEFAULT '',
    last_name TEXT NOT NULL DEFAULT '',
    mobile_number TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_mig_members_no ON MigMembers(membership_no);
`);

const MIG_MEMBERS_BACKUP_PATH = path.resolve(path.dirname(DB_PATH), 'mig_members_persistent.json');

function backupMigMembersToDisk() {
  try {
    const all = db
      .prepare('SELECT id, sr_no, membership_no, first_name, last_name, mobile_number, created_at FROM MigMembers ORDER BY CAST(sr_no AS INTEGER) ASC, created_at ASC')
      .all();
    fs.writeFileSync(MIG_MEMBERS_BACKUP_PATH, JSON.stringify(all, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to persist MigMembers backup:', err);
  }
}

function restoreMigMembersFromDiskIfEmpty() {
  try {
    const count = (db.prepare('SELECT COUNT(*) as c FROM MigMembers').get() as { c: number }).c;
    if (count === 0 && fs.existsSync(MIG_MEMBERS_BACKUP_PATH)) {
      const raw = JSON.parse(fs.readFileSync(MIG_MEMBERS_BACKUP_PATH, 'utf8'));
      if (Array.isArray(raw) && raw.length > 0) {
        const stmt = db.prepare(`
          INSERT OR IGNORE INTO MigMembers (id, sr_no, membership_no, first_name, last_name, mobile_number, created_at)
          VALUES (@id, @sr_no, @membership_no, @first_name, @last_name, @mobile_number, @created_at)
        `);
        const tx = db.transaction(() => {
          for (const m of raw) {
            if (!m?.membership_no) continue;
            stmt.run({
              id: m.id || `mig_${crypto.randomUUID()}`,
              sr_no: String(m.sr_no || ''),
              membership_no: String(m.membership_no).trim(),
              first_name: String(m.first_name || ''),
              last_name: String(m.last_name || ''),
              mobile_number: String(m.mobile_number || ''),
              created_at: m.created_at || new Date().toISOString(),
            });
          }
        });
        tx();
      }
    }
  } catch (err) {
    console.error('Failed to restore MigMembers backup:', err);
  }
}

restoreMigMembersFromDiskIfEmpty();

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
  { id: 'hl_6', title: 'BEYOND BOARDROOMS', subtitle: 'Build camaraderie beyond business through sport and mixer events.', day: '8–9 January 2027' },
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
  email: 'register@migindia.org',
  phone: '+91 849 898 0000',
  officeAddress: 'CTS No. 3201B, Bldg No. A Symphony, Range Hills Road, Ashok Nagar, Pune - 411020, Maharashtra, India',
  legalName: 'Mahesh Industrial Group',
  website: 'https://migindia.org',
  helplineHours: 'Mon – Sat, 10:00 AM to 7:00 PM IST',
};

const officialSpeakers = [
  {
    id: 'spk_1',
    name: 'Shrigopal Kabra',
    image_url: '/assets/speakers/shrigopal-kabra.jpg',
    time_label: 'Managing Director',
    topic: 'RR Kabel / RR Global',
  },
  {
    id: 'spk_2',
    name: 'Ashish Malpani',
    image_url: '/assets/speakers/ashish-malpani.png',
    time_label: 'Director',
    topic: 'Malpani Group',
  },
  {
    id: 'spk_3',
    name: 'Manish Maheshwari',
    image_url: '/assets/speakers/manish-maheshwari.jpg',
    time_label: 'Partner / Designated Partner',
    topic: 'Majestique Landmarks',
  },
  {
    id: 'spk_4',
    name: 'Nitin Nyati',
    image_url: '/assets/speakers/nitin-nyati.jpg',
    time_label: 'Chairman & Managing Director',
    topic: 'Nyati Group',
  },
  {
    id: 'spk_5',
    name: 'Anurag Sinha',
    image_url: '/assets/speakers/anurag-sinha.jpg',
    time_label: 'Co-founder & CEO',
    topic: 'FPL Technologies / OneCard',
  },
  {
    id: 'spk_6',
    name: 'Bhavesh Thakkar',
    image_url: '/assets/speakers/bhavesh-thakkar.jpg',
    time_label: 'Partner, Tax & Regulatory Services',
    topic: 'EY India',
  },
  {
    id: 'spk_7',
    name: 'Kanak Jain',
    image_url: '/assets/speakers/kanak-jain.jpg',
    time_label: 'Business Coach',
    topic: 'The Quantum Shift',
  },
  {
    id: 'spk_8',
    name: 'Kartikeya Baldawa',
    image_url: '/assets/speakers/kartikeya-baldawa.jpg',
    time_label: 'Founder & CEO',
    topic: 'KSM-66 Ashwagandha',
  },
  {
    id: 'spk_9',
    name: 'Suresh Sodhani',
    image_url: '/assets/speakers/suresh-sodhani.jpg',
    time_label: 'MD, Century Enka Ltd.',
    topic: 'Jury Member · Ventures & Mentors',
  },
  {
    id: 'spk_10',
    name: 'Sh. Arun Maheshwari',
    image_url: '/assets/speakers/arun-maheshwari.jpg',
    time_label: 'MD, JSW Infrastructure',
    topic: 'Sat, 09 Jan · 3:15 PM · Keynote',
  },
  {
    id: 'spk_11',
    name: 'Jayant Mundhra',
    image_url: '/assets/speakers/jayant-mundhra.jpg',
    time_label: 'Author and Business Analyst',
    topic: '',
  },
  {
    id: 'spk_12',
    name: 'Gauri Kirloskar',
    image_url: '/assets/speakers/gauri-kirloskar.jpg',
    time_label: 'MD, Kirloskar Oil Engines',
    topic: '',
  },
];

const officialSponsors = [
  {
    id: 'spn_1',
    name: 'RR KABEL',
    tier: 'Title Sponsor',
    logo_url: '/assets/aistudio/RR_logo_cropped.jpeg',
  },
  {
    id: 'spn_2',
    name: 'Supreme Industries',
    tier: 'Platinum Sponsor',
    logo_url: '/assets/sponsors/supreme-industries.svg',
  },
  {
    id: 'spn_3',
    name: 'Majestic Group',
    tier: 'Gold Sponsor',
    logo_url: '/assets/sponsors/majestic-group.png',
  },
  {
    id: 'spn_4',
    name: 'Estofa Consco',
    tier: 'Kit Sponsor',
    logo_url: '/assets/sponsors/estofa-consco.png',
  },
  {
    id: 'spn_5',
    name: 'Century Enka',
    tier: 'Silver Sponsor',
    logo_url: '/assets/sponsors/century-enka.png',
  },
  {
    id: 'spn_6',
    name: 'Alchemist',
    tier: 'Silver Sponsor',
    logo_url: '/assets/sponsors/alchemist.png',
  },
  {
    id: 'spn_7',
    name: 'Lacma',
    tier: 'Silver Sponsor',
    logo_url: '/assets/sponsors/lacma.webp',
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
    terms_content: '1. Registration for MIG BIZCON 2027 is confirmed only upon verified payment confirmation (inclusive of 18% GST) via our official payment gateway.\n2. Optional stay add-ons (FLAME University Campus at ₹2,000 + 18% GST or Oxford Golf Club at ₹5,000 + 18% GST) cover the night of 8 January 2027.\n3. Complimentary Pickup & Drop from Pune Railway Station and Pune Airport is available upon request and as per availability after travel details are received from the attendee.\n4. Check-in at FLAME University, Pune requires presenting your unique opaque QR Registration Pass on 8 and 9 January 2027.\n5. Refund & Cancellation Policy: Passes are non-transferrable and non-refundable.\n6. Product / Service Listing & INR Pricing: MIG Member Pass — ₹3,000 (+ 18% GST); Non-Member (Delegate) Pass — ₹6,000 (+ 18% GST).',
    privacy_content: '1. Your mobile number, email address, and payment transaction references are strictly confidential and are never exposed on public map views, registration walls, or public API endpoints.\n2. Only delegates who explicitly opt in to Public Profile Visibility appear by name and company on the Live Registration Wall and City Map listings.\n3. Your uploaded photograph or selfie is displayed on the public wall only if you grant separate photograph display consent.\n4. Delegates who opt out of public visibility still contribute anonymously to city, state, and national participation counts, and may update their privacy preferences at any time.',
    mig_logo_url: OFFICIAL_MIG_LOGO_URL,
    bizcon_logo_url: '/assets/aistudio/RR_Kabel_Bizcon_7d5c3a0d.png',
    registration_closed_message: 'Online registrations for MIG BIZCON 2027 are currently paused by the organizing committee. Please contact register@migindia.org for assistance.',
    wall_settings_json: JSON.stringify(officialWallSettings),
    speakers_json: JSON.stringify(officialSpeakers),
    sponsors_json: JSON.stringify(officialSponsors),
  });
} else {
  let currentSpeakers = existingSettings.speakers_json;
  try {
    const parsedExisting: any[] = JSON.parse(String(existingSettings.speakers_json || '[]'));
    if (!Array.isArray(parsedExisting) || parsedExisting.length === 0) {
      currentSpeakers = JSON.stringify(officialSpeakers);
    } else {
      // Preserve ALL existing speakers & customized images/labels; only append missing new speakers
      const existingNames = new Set(
        parsedExisting.map((s) => String(s?.name || '').trim().toLowerCase())
      );
      const speakersToAppend = officialSpeakers.filter(
        (s) =>
          (s.id === 'spk_11' || s.id === 'spk_12') &&
          !existingNames.has(String(s.name || '').trim().toLowerCase())
      );
      currentSpeakers =
        speakersToAppend.length > 0
          ? JSON.stringify([...parsedExisting, ...speakersToAppend])
          : existingSettings.speakers_json;
    }
  } catch {
    currentSpeakers = existingSettings.speakers_json || JSON.stringify(officialSpeakers);
  }
  const currentSponsors =
    existingSettings.sponsors_json && existingSettings.sponsors_json !== '[]'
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
    terms_content: '1. Registration for MIG BIZCON 2027 is confirmed only upon verified payment confirmation (inclusive of 18% GST) via our official payment gateway.\n2. Optional stay add-ons (FLAME University Campus at ₹2,000 + 18% GST or Oxford Golf Club at ₹5,000 + 18% GST) cover the night of 8 January 2027.\n3. Complimentary Pickup & Drop from Pune Railway Station and Pune Airport is available upon request and as per availability after travel details are received from the attendee.\n4. Check-in at FLAME University, Pune requires presenting your unique opaque QR Registration Pass on 8 and 9 January 2027.\n5. Refund & Cancellation Policy: Passes are non-transferrable and non-refundable.\n6. Product / Service Listing & INR Pricing: MIG Member Pass — ₹3,000 (+ 18% GST); Non-Member (Delegate) Pass — ₹6,000 (+ 18% GST).',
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
    name: 'MIG Member',
    description:
      'Verified MIG members. Full access to keynotes, concurrent workshops, expo, and networking dinner; excluding stay.',
    fee_inr: 3000,
    discount_label: 'MIG Member Pass',
    capacity: 1500,
    active: 1,
    sort_order: 1,
  },
  {
    id: 'cat_non_member',
    name: 'Delegate',
    description:
      'Business owners, industry leaders, and professionals across India. Full two-day conclave, masterclasses, and networking dinner; excluding stay.',
    fee_inr: 6000,
    discount_label: 'Delegate Conclave Pass',
    capacity: 1500,
    active: 1,
    sort_order: 2,
  },
  {
    id: 'cat_delegate_day1',
    name: 'Delegate Day 1',
    description:
      'One-day delegate pass valid for Day 1 (Friday, 8 January 2027) under MUM-ONEDAY referral.',
    fee_inr: 3000,
    discount_label: 'Delegate Day 1 Pass',
    capacity: 1500,
    active: 1,
    sort_order: 3,
  },
  {
    id: 'cat_delegate_day2',
    name: 'Delegate Day 2',
    description:
      'One-day delegate pass valid for Day 2 (Saturday, 9 January 2027) under MUM-ONEDAY referral.',
    fee_inr: 3000,
    discount_label: 'Delegate Day 2 Pass',
    capacity: 1500,
    active: 1,
    sort_order: 4,
  },
];

for (const cat of officialCategories) {
  upsertCat.run(cat);
}
db.prepare(
  "UPDATE RegistrationCategories SET active = 0 WHERE id NOT IN ('cat_member', 'cat_non_member', 'cat_delegate_day1', 'cat_delegate_day2')"
).run();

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
      speaker: 'Finalist Founders & Jury Panel (incl. Suresh Sodhani, MD, Century Enka Ltd.)',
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
      time_label: '14:20 – 15:15',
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
      id: 'ses_d2_arun_maheshwari',
      day_date: '2027-01-09',
      slot_id: 'D2_SLOT_07B_KEYNOTE',
      time_label: '15:15 – 15:45',
      session_type: 'KEYNOTE',
      track_name: 'Main Plenary',
      title: 'Keynote Address: Scaling Infrastructure & Global Trade',
      speaker: 'Sh. Arun Maheshwari · MD, JSW Infrastructure',
      venue_room: 'Main Auditorium',
      description: 'Special plenary keynote on infrastructure scale, port logistics, and enterprise leadership.',
      capacity: 1500,
      sort_order: 29,
    },
    {
      id: 'ses_d2_closing',
      day_date: '2027-01-09',
      slot_id: 'D2_SLOT_08_CLOSING',
      time_label: '15:45 – 16:15',
      session_type: 'NETWORKING',
      track_name: 'Main Plenary',
      title: 'Closing Address & Farewell High Tea',
      speaker: 'MIG BIZCON 2027 Organizing Committee',
      venue_room: 'Main Concourse',
      description: 'Vote of thanks and farewell networking tea.',
      capacity: 1500,
      sort_order: 30,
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

// Seed default Site Admin account (admin / 12345678) if not already present
const existingDefaultAdmin = db
  .prepare("SELECT id FROM AdminUsers WHERE LOWER(email) = 'admin'")
  .get() as { id: string } | undefined;

if (!existingDefaultAdmin) {
  db.prepare(`
    INSERT INTO AdminUsers (id, name, email, password_hash, role, active, created_at)
    VALUES (@id, @name, @email, @password_hash, 'SUPER_ADMIN', 1, @created_at)
  `).run({
    id: `adm_${crypto.randomUUID()}`,
    name: 'Site Admin',
    email: 'admin',
    password_hash: hashPassword('12345678'),
    created_at: new Date().toISOString(),
  });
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
  // Remove any Felicitations / Sponsor Felicitation sessions from the program calendar
  try {
    db.prepare(
      `DELETE FROM ProgramSessions
       WHERE LOWER(title) LIKE '%felicitation%'
          OR LOWER(description) LIKE '%felicitation%'
          OR LOWER(speaker) LIKE '%felicitation%'
          OR LOWER(title) LIKE '%title sponsor%platinum%'
          OR LOWER(title) LIKE '%all other sponsors%'`
    ).run();
  } catch (err) {
    console.warn('Non-fatal ProgramSessions cleanup warning:', err);
  }

  const sessions = (
    db
      .prepare('SELECT * FROM ProgramSessions ORDER BY day_date ASC, sort_order ASC')
      .all() as Record<string, any>[]
  ).filter((s) => {
    const text = `${s.title || ''} ${s.description || ''} ${s.speaker || ''}`.toLowerCase();
    return (
      !text.includes('felicitation') &&
      !text.includes('all other sponsors') &&
      !(text.includes('title sponsor') && text.includes('platinum'))
    );
  });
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
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (req) {
    const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const xfHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim();
    if (xfHost) {
      const isLocal = xfHost.startsWith('localhost') || xfHost.startsWith('127.0.0.1');
      if (isLocal && envUrl) {
        return envUrl;
      }
      const proto = xfProto || (isLocal ? 'http' : 'https');
      return `${proto}://${xfHost}`.replace(/\/+$/, '');
    }
  }
  if (envUrl) {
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

async function sendSmtpEmail(opts: {
  to: string;
  subject: string;
  html: string;
  pdfAttachment?: { filename: string; base64: string };
}): Promise<{ sent: boolean; status: string }> {
  const smtpUser = (process.env.SMTP_USER || 'nladdad2003@gmail.com').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  const smtpHost = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const smtpPort = Number(process.env.SMTP_PORT || 465);
  const smtpFrom = (process.env.SMTP_FROM || `MIG BIZCON 2027 <${smtpUser}>`).trim();

  if (!smtpPass) {
    return { sent: false, status: 'LOGGED_NO_SMTP_PASS' };
  }

  const boundary = `----=_Part_${crypto.randomBytes(12).toString('hex')}`;
  const cleanHtmlBase64 = Buffer.from(opts.html, 'utf8').toString('base64').replace(/(.{76})/g, '$1\r\n');
  const lines = [
    `From: ${smtpFrom}`,
    `To: ${opts.to}`,
    `Subject: =?UTF-8?B?${Buffer.from(opts.subject, 'utf8').toString('base64')}?=`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    cleanHtmlBase64,
  ];

  if (opts.pdfAttachment?.base64) {
    const cleanPdfB64 = opts.pdfAttachment.base64
      .replace(/^data:application\/pdf;[^,]+,/, '')
      .replace(/\s+/g, '')
      .replace(/(.{76})/g, '$1\r\n');
    lines.push(
      `--${boundary}`,
      `Content-Type: application/pdf; name="${opts.pdfAttachment.filename}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${opts.pdfAttachment.filename}"`,
      '',
      cleanPdfB64
    );
  }

  lines.push(`--${boundary}--`, '');
  const rawMessage = lines.join('\r\n').replace(/^\./gm, '..');

  return new Promise((resolve) => {
    const socket = tls.connect({ host: smtpHost, port: smtpPort, servername: smtpHost }, () => { });
    let buffer = '';
    let step = 0;

    const sendCmd = (cmd: string) => {
      socket.write(`${cmd}\r\n`);
    };

    socket.setTimeout(15000);
    socket.on('timeout', () => {
      socket.destroy();
      resolve({ sent: false, status: 'SMTP_TIMEOUT' });
    });
    socket.on('error', () => {
      resolve({ sent: false, status: 'SMTP_ERROR' });
    });

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const responseLines = buffer.split(/\r?\n/);
      if (!buffer.endsWith('\n')) return;
      const lastLine = responseLines.filter(Boolean).pop() || '';
      if (!/^\d{3}\s/.test(lastLine)) return;
      const code = Number(lastLine.slice(0, 3));
      buffer = '';

      if (code >= 400) {
        socket.end();
        resolve({ sent: false, status: `SMTP_ERR_${code}` });
        return;
      }

      if (step === 0) {
        step = 1;
        sendCmd('EHLO migindia.org');
      } else if (step === 1) {
        step = 2;
        sendCmd('AUTH LOGIN');
      } else if (step === 2) {
        step = 3;
        sendCmd(Buffer.from(smtpUser, 'utf8').toString('base64'));
      } else if (step === 3) {
        step = 4;
        sendCmd(Buffer.from(smtpPass, 'utf8').toString('base64'));
      } else if (step === 4) {
        step = 5;
        sendCmd(`MAIL FROM:<${smtpUser}>`);
      } else if (step === 5) {
        step = 6;
        sendCmd(`RCPT TO:<${opts.to}>`);
      } else if (step === 6) {
        step = 7;
        sendCmd('DATA');
      } else if (step === 7) {
        step = 8;
        socket.write(`${rawMessage}\r\n.\r\n`);
      } else if (step === 8) {
        step = 9;
        sendCmd('QUIT');
        resolve({ sent: true, status: 'SENT' });
      }
    });
  });
}

async function sendInteraktWhatsAppNotification(params: {
  phone: string;
  fullName: string;
  registrationNumber: string;
  categoryName: string;
  ticketUrl: string;
}) {
  const apiKey = (process.env.INTERAKT_API_KEY || '').trim();
  const templateName = (process.env.INTERAKT_TEMPLATE_NAME || 'bizcon2027_pass_confirmation').trim();
  if (!apiKey) {
    return { sent: false, status: 'INTERAKT_NOT_CONFIGURED' };
  }
  const digits = String(params.phone || '').replace(/[^\d]/g, '').slice(-10);
  if (digits.length < 10) {
    return { sent: false, status: 'INVALID_PHONE' };
  }
  try {
    const res = await fetch('https://api.interakt.ai/v1/public/message/', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        countryCode: '+91',
        phoneNumber: digits,
        callbackData: params.registrationNumber,
        type: 'Template',
        template: {
          name: templateName,
          languageCode: 'en',
          bodyValues: [
            params.fullName,
            params.registrationNumber,
            params.categoryName,
            params.ticketUrl,
          ],
        },
      }),
    });
    return { sent: res.ok, status: res.ok ? 'INTERAKT_SENT' : `INTERAKT_HTTP_${res.status}` };
  } catch {
    return { sent: false, status: 'INTERAKT_ERROR' };
  }
}

function renderConfirmationEmailFromTemplate(vars: Record<string, string>): {
  subject: string;
  html: string;
} {
  const tplPath = path.resolve(process.cwd(), 'templates', 'confirmation-email.html');
  let html = '';
  try {
    html = fs.readFileSync(tplPath, 'utf8');
  } catch {
    html = `<p>Dear {{full_name}}, your MIG BIZCON 2027 pass ({{registration_number}}) is confirmed. <a href="{{ticket_url}}">Open Pass</a></p>`;
  }

  for (const [k, v] of Object.entries(vars)) {
    html = html.split(`{{${k}}}`).join(v || '');
  }

  const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
  const subject = titleMatch
    ? titleMatch[1].replace(/&amp;/g, '&').trim()
    : `Confirmed [${vars.registration_number}] — Your MIG BIZCON 2027 Pass`;

  return { subject, html };
}

const isPassUnlocked = (reg: Record<string, any>) =>
  reg.registration_status === 'CONFIRMED' && reg.payment_status === 'PAID';

async function buildPassInput(reg: Record<string, any>) {
  const settings = getParsedEventSettings();
  const qr = await QRCode.toDataURL(reg.opaque_qr_token, {
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 360,
    color: { dark: '#120736', light: '#FFFFFF' },
  });
  return {
    full_name: String(reg.full_name || ''),
    company: String(reg.company || ''),
    designation: String(reg.designation || ''),
    city: String(reg.city || ''),
    state: String(reg.state || ''),
    category_name: String(reg.category_name_snapshot || 'Delegate'),
    registration_number: String(reg.registration_number || ''),
    profile_image_data: String(reg.profile_image_data || ''),
    qr_code_data_url: qr,
    event_dates: settings.dates_display,
    event_title: settings.event_title,
    migLogoUrl: settings.mig_logo_url,
  };
}

/** Server-rendered entry pass as base64 PDF (no data: prefix). */
async function buildPassPdfBase64(reg: Record<string, any>): Promise<string> {
  const jpeg = await renderPassJpeg(await buildPassInput(reg));
  return jpegToPdf(jpeg, 1080, 1080).toString('base64');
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
  customHtml?: string;
  pdfAttachment?: { filename: string; base64: string };
}) {
  const settings = getParsedEventSettings();
  const html = params.customHtml || `
    <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 620px; margin: 0 auto; background: #14073A; color: #FFFFFF; border: 1px solid #00AEEF; border-radius: 8px; overflow: hidden;">
      <div style="background: #1E0B54; padding: 24px 28px; border-bottom: 2px solid #00AEEF;">
        <div style="font-size: 12px; font-weight: 800; letter-spacing: 2px; color: #00AEEF;">${settings.organiser_name.toUpperCase()}</div>
        <div style="font-size: 28px; font-weight: 800; letter-spacing: -0.5px; margin-top: 4px;">${settings.event_title} <span style="color: #00AEEF;">| ${settings.tagline}</span></div>
        <div style="font-size: 13px; color: #CBD5E1; margin-top: 4px;">${settings.dates_display} · ${settings.venue_name}</div>
      </div>
      <div style="padding: 28px;">
        <h2 style="margin: 0 0 16px 0; font-size: 20px; color: #00AEEF;">${params.heading}</h2>
        ${params.bodyLines.map((line) => `<p style="margin: 0 0 12px 0; font-size: 14px; line-height: 1.6; color: #E2E8F0;">${line}</p>`).join('')}
        ${params.ctaLabel && params.ctaUrl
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

  const emailId = `eml_${crypto.randomUUID()}`;
  db.prepare(`
    INSERT INTO EmailNotifications (id, registration_id, recipient_email, template_type, subject, body_html, delivery_status, sent_at)
    VALUES (@id, @registration_id, @recipient_email, @template_type, @subject, @body_html, 'QUEUED', @sent_at)
  `).run({
    id: emailId,
    registration_id: params.registrationId,
    recipient_email: params.recipientEmail,
    template_type: params.templateType,
    subject: params.subject,
    body_html: html,
    sent_at: new Date().toISOString(),
  });

  sendSmtpEmail({
    to: params.recipientEmail,
    subject: params.subject,
    html,
    pdfAttachment: params.pdfAttachment,
  })
    .then((res) => {
      db.prepare('UPDATE EmailNotifications SET delivery_status = ? WHERE id = ?').run(res.status, emailId);
    })
    .catch(() => {
      db.prepare("UPDATE EmailNotifications SET delivery_status = 'SMTP_ERROR' WHERE id = ?").run(emailId);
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
  params.set('billing_address', String(regRow.billing_address || regRow.company || ''));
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

function calculateGroupPricing(memberCount: number) {
  const count = Math.max(0, Math.floor(memberCount));
  const basePerMember = 6000;
  const discountPercent = count >= 40 ? 15 : count >= 20 ? 10 : 0;
  const slashedPerMember = Math.round((basePerMember * (100 - discountPercent)) / 100);
  const originalSubtotal = basePerMember * count;
  const originalGst = Math.round(originalSubtotal * 0.18);
  const originalTotal = originalSubtotal + originalGst;
  const subtotal = slashedPerMember * count;
  const gstAmount = Math.round(subtotal * 0.18);
  const totalPayable = subtotal + gstAmount;
  return {
    memberCount: count,
    basePerMember,
    discountPercent,
    slashedPerMember,
    originalSubtotal,
    originalGst,
    originalTotal,
    subtotal,
    gstAmount,
    totalPayable,
  };
}

function buildInitialsAvatarSvg(fullName: string): string {
  const parts = String(fullName || 'Delegate')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : (parts[0]?.slice(0, 2) || 'MD').toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1E0B54"/><stop offset="100%" stop-color="#0B0324"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/><circle cx="200" cy="200" r="150" fill="#00AEEF" fill-opacity="0.16" stroke="#00AEEF" stroke-width="6"/><text x="200" y="226" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="128" font-weight="800" fill="#FFFFFF">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function generateGroupPortalPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

async function sendAccommodationConfirmationEmail(params: {
  reg: Record<string, any>;
  stayOptionId: string;
  stayFeeInr: number;
  stayGstInr: number;
  totalStayInr: number;
  trackingId: string;
  orderId: string;
  appUrl: string;
}) {
  const settings = getParsedEventSettings();
  const stayObj = (settings.stay_options || []).find((s: any) => s.id === params.stayOptionId);
  const stayTitle =
    stayObj?.label ||
    (params.stayOptionId === 'OXFORD_GOLF_CLUB'
      ? 'Oxford Golf Club / Resort (Dual Occupancy)'
      : 'FLAME University Campus Stay (Dual Occupancy)');
  const ticketUrl = `${params.appUrl}/mypass?ticket=${params.reg.opaque_qr_token}`;
  const updatedTotal = Number(params.reg.locked_fee_inr || 0);

  let pdfBase64 = '';
  try {
    pdfBase64 = await buildPassPdfBase64(params.reg);
  } catch (err) {
    console.error('Renewed Pass PDF generation failed for stay confirmation:', err);
  }

  sendTransactionalEmail({
    registrationId: params.reg.id,
    recipientEmail: params.reg.email,
    templateType: 'PAYMENT_CONFIRMATION',
    subject: `Accommodation Confirmed & Renewed Pass [${params.reg.registration_number || 'MIG BIZCON 2027'}] — ${stayTitle}`,
    heading: 'Accommodation Booking Confirmed!',
    bodyLines: [
      `Dear ${params.reg.full_name},`,
      `Your standalone accommodation payment of <strong>₹${params.totalStayInr.toLocaleString('en-IN')}</strong> (₹${params.stayFeeInr.toLocaleString('en-IN')} + ₹${params.stayGstInr.toLocaleString('en-IN')} GST) has been verified.`,
      `<strong>Property:</strong> ${stayTitle}<br/><strong>Stay Night:</strong> Night of 8 January 2027 (Dual Occupancy)<br/><strong>Order ID:</strong> <code>${params.orderId}</code> · <strong>Tracking ID:</strong> <code>${params.trackingId}</code><br/><strong>Updated Total (Pass + Stay incl. GST):</strong> ₹${updatedTotal.toLocaleString('en-IN')}`,
      `Your renewed delegate pass PDF is attached to this email, and your <strong>My Accommodation</strong> tab and GST Tax Invoice on the portal have been updated automatically.`,
    ],
    ctaLabel: 'VIEW MY ACCOMMODATION & PASS',
    ctaUrl: ticketUrl,
    pdfAttachment: pdfBase64
      ? {
          filename: `MIG_BIZCON_2027_${params.reg.registration_number || 'Pass'}_Renewed_Pass.pdf`,
          base64: pdfBase64,
        }
      : undefined,
  });
}

function completeGroupBookingPayment(
  groupId: string,
  trackingId: string,
  req?: Request
): Record<string, any> {
  const grp = db.prepare('SELECT * FROM GroupBookings WHERE id = ?').get(groupId) as Record<string, any>;
  if (!grp) throw new Error('Group booking not found');

  const now = new Date().toISOString();
  let portalUsername = String(grp.portal_username || '').trim();
  let portalPassword = String(grp.portal_password || '').trim();

  if (!portalUsername) {
    const paidCount = (
      db.prepare("SELECT COUNT(*) as c FROM GroupBookings WHERE portal_username != ''").get() as { c: number }
    ).c;
    portalUsername = `MIGGRP-${1001 + paidCount}`;
  }
  if (!portalPassword) {
    portalPassword = generateGroupPortalPassword();
  }

  db.prepare(`
    UPDATE GroupBookings
    SET payment_status = 'PAID',
        ccavenue_tracking_id = COALESCE(NULLIF(@tracking_id, ''), ccavenue_tracking_id),
        portal_username = @portal_username,
        portal_password = @portal_password,
        paid_at = COALESCE(NULLIF(paid_at, ''), @now)
    WHERE id = @id
  `).run({
    tracking_id: trackingId,
    portal_username: portalUsername,
    portal_password: portalPassword,
    now,
    id: grp.id,
  });

  const updated = db.prepare('SELECT * FROM GroupBookings WHERE id = ?').get(grp.id) as Record<string, any>;

  if (grp.payment_status !== 'PAID') {
    const appUrl = resolvePublicOrigin(req);
    sendTransactionalEmail({
      registrationId: `GROUP_${grp.id}`,
      recipientEmail: updated.booker_email,
      templateType: 'PAYMENT_CONFIRMATION',
      subject: `Group Booking Confirmed [${updated.group_name}] — Portal Login & Next Steps`,
      heading: `Group Booking Confirmed (${updated.member_count} Members)`,
      bodyLines: [
        `Dear ${updated.booker_name},`,
        `Thank you for completing the payment of <strong>₹${Number(updated.total_payable_inr || 0).toLocaleString('en-IN')}</strong> for <strong>${updated.group_name}</strong> (${updated.member_count} delegate seats).`,
        `<strong>Your Group Booking Portal Credentials:</strong><br/>Login ID: <code>${updated.portal_username}</code><br/>Password: <code>${updated.portal_password}</code>`,
        `<strong>Next Steps to Add Your Delegates:</strong><br/>1. Visit <a href="${appUrl}" style="color:#00AEEF;">${appUrl}</a> and click <strong>My Pass</strong>.<br/>2. Open the <strong>Group Booking</strong> tab and sign in with the Login ID and Password above.<br/>3. Add each delegate's details line-by-line or upload an Excel (.xlsx/.csv) sheet and confirm registration. Each added delegate will automatically receive their individual pass instructions and GST invoice access.`,
      ],
      ctaLabel: 'OPEN GROUP BOOKING PORTAL',
      ctaUrl: `${appUrl}/?group=${encodeURIComponent(updated.link_token)}`,
    });
  }

  return updated;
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
  groupLinkToken?: string;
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

  // Handle Group Booking CCAvenue Orders (order_id starts with 'GRP-')
  if (orderId.startsWith('GRP-')) {
    const grpRow = db
      .prepare('SELECT * FROM GroupBookings WHERE ccavenue_order_id = ?')
      .get(orderId) as Record<string, any> | undefined;
    if (!grpRow) {
      return { status: 404, ok: false, message: `Unknown Group Booking order_id: ${orderId}` };
    }
    if (orderStatus.toLowerCase() === 'success') {
      const expectedGroupInr = Math.round(Number(grpRow.total_payable_inr || 0));
      if (paidAmountInr !== expectedGroupInr) {
        return {
          status: 400,
          ok: false,
          message: `Group Booking amount mismatch: expected ₹${expectedGroupInr}, received ₹${paidAmountInr}.`,
          groupLinkToken: grpRow.link_token,
          orderStatus: 'Failure',
        };
      }
      const finalized = completeGroupBookingPayment(grpRow.id, trackingId);
      return {
        status: 200,
        ok: true,
        message: `Group Booking payment verified (Tracking ID: ${trackingId}).`,
        groupLinkToken: finalized.link_token,
        orderStatus: 'Success',
      };
    } else {
      const mapped = orderStatus.toLowerCase() === 'aborted' ? 'UNPAID' : 'FAILED';
      db.prepare('UPDATE GroupBookings SET payment_status = ? WHERE id = ?').run(mapped, grpRow.id);
      return {
        status: 200,
        ok: false,
        message: `Group Booking payment ${orderStatus}.`,
        groupLinkToken: grpRow.link_token,
        orderStatus,
      };
    }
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
  const expectedInr = Math.round(Number(txRow.amount_inr || regRow.locked_fee_inr));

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

    const isStayAddOn = orderId.startsWith('STAY-');
    let stayMetaForEmail: { stayOption: string; stayFeeInr: number; stayGstInr: number; totalStayInr: number } | null = null;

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

      if (isStayAddOn) {
        let stayMeta: { stayOption?: string; stayFeeInr?: number; stayGstInr?: number } = {};
        try {
          stayMeta = JSON.parse(String(txRow.gateway_response_json || '{}'));
        } catch {
          stayMeta = {};
        }
        const addStayFee = Math.round(Number(stayMeta.stayFeeInr || 0));
        const addStayGst = Math.round(Number(stayMeta.stayGstInr || 0));
        const addTotal = addStayFee + addStayGst;
        const stayOptionStr = String(stayMeta.stayOption || 'NONE');
        stayMetaForEmail = {
          stayOption: stayOptionStr,
          stayFeeInr: addStayFee,
          stayGstInr: addStayGst,
          totalStayInr: addTotal,
        };
        db.prepare(`
          UPDATE Registrations
          SET stay_option = @stay_option,
              stay_fee_inr = @stay_fee_inr,
              subtotal_fee_inr = subtotal_fee_inr + @stay_fee_inr,
              gst_amount_inr = gst_amount_inr + @stay_gst_inr,
              locked_fee_inr = locked_fee_inr + @add_total
          WHERE id = @reg_id
        `).run({
          stay_option: stayOptionStr,
          stay_fee_inr: addStayFee,
          stay_gst_inr: addStayGst,
          add_total: addTotal,
          reg_id: regRow.id,
        });
      } else {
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
        result: isStayAddOn
          ? `CCAvenue Stay Add-On Success: ${stayMetaForEmail?.stayOption} added to ${registrationNumber} (${regRow.full_name}, Tracking ID: ${trackingId})`
          : `CCAvenue Success: Confirmed registration ${registrationNumber} (${regRow.full_name}, Tracking ID: ${trackingId})`,
        payload_summary_json: JSON.stringify({
          orderId,
          trackingId,
          bankRefNo,
          registrationNumber,
          amountInr: expectedInr,
          orderStatus,
          stayOption: stayMetaForEmail?.stayOption,
        }),
      });

      db.prepare('UPDATE GatewayConfig SET last_webhook_at = ? WHERE id = 1').run(now);
    });

    confirmTx();

    const appUrl = process.env.APP_URL || `http://localhost:${PORT}`;
    const ticketUrl = `${appUrl}/?ticket=${regRow.opaque_qr_token}`;

    if (isStayAddOn && stayMetaForEmail) {
      const updatedRegForStay = db
        .prepare('SELECT * FROM Registrations WHERE id = ?')
        .get(regRow.id) as Record<string, any>;
      void sendAccommodationConfirmationEmail({
        reg: updatedRegForStay,
        stayOptionId: stayMetaForEmail.stayOption,
        stayFeeInr: stayMetaForEmail.stayFeeInr,
        stayGstInr: stayMetaForEmail.stayGstInr,
        totalStayInr: stayMetaForEmail.totalStayInr,
        trackingId,
        orderId,
        appUrl,
      });
      return {
        status: 200,
        ok: true,
        message: `CCAvenue stay payment verified (Tracking ID: ${trackingId}) and accommodation added to ${registrationNumber}.`,
        registrationNumber,
        opaqueQrToken: regRow.opaque_qr_token,
        orderStatus: 'Success',
      };
    }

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

    const settings = getParsedEventSettings();
    const renderedConfirmation = renderConfirmationEmailFromTemplate({
      full_name: String(regRow.full_name || ''),
      registration_number: String(registrationNumber || 'CONFIRMED'),
      category_name: String(regRow.category_name_snapshot || 'Delegate'),
      company: String(regRow.company || ''),
      designation: String(regRow.designation || ''),
      dates_display: settings.dates_display || '08–09 JAN 2027',
      venue_name: settings.venue_name || 'FLAME University, Pune',
      ticket_url: ticketUrl,
      organiser_name: settings.organiser_name || 'Mahesh Industrial Group (MIG)',
      contact_email: settings.contact?.email || 'register@migindia.org',
    });

    void (async () => {
      let pdfBase64 = '';
      try {
        const freshReg = db.prepare('SELECT * FROM Registrations WHERE id = ?').get(regRow.id) as Record<string, any>;
        pdfBase64 = await buildPassPdfBase64(freshReg);
      } catch (err) {
        console.error('Pass PDF generation failed:', err);
      }
      sendTransactionalEmail({
        registrationId: regRow.id,
        recipientEmail: regRow.email,
        templateType: 'REGISTRATION_CONFIRMATION',
        subject: renderedConfirmation.subject,
        heading: `You're Confirmed for MIG BIZCON 2027!`,
        bodyLines: [],
        customHtml: renderedConfirmation.html,
        pdfAttachment: pdfBase64
          ? {
            filename: `MIG_BIZCON_2027_${registrationNumber || 'Pass'}_Pass.pdf`,
            base64: pdfBase64,
          }
          : undefined,
      });
      if (pdfBase64) {
        db.prepare('UPDATE Registrations SET pass_email_sent = 1 WHERE id = ?').run(regRow.id);
      }
    })();

    void sendInteraktWhatsAppNotification({
      phone: String(regRow.phone || ''),
      fullName: String(regRow.full_name || ''),
      registrationNumber: String(registrationNumber || ''),
      categoryName: String(regRow.category_name_snapshot || 'Delegate'),
      ticketUrl,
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
app.set('trust proxy', 1);

// OWASP Security Headers Middleware
app.use((req: Request, res: Response, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// In-Memory Sliding-Window Rate Limiter for Sensitive Public & Auth Routes
function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: () => void) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    const recent = (hits.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({
        error: 'Too many requests from this IP. Please wait a few minutes and try again.',
      });
      return;
    }
    recent.push(now);
    hits.set(ip, recent);
    if (hits.size > 5000) {
      for (const [k, list] of hits.entries()) {
        if (list.every((ts) => now - ts >= windowMs)) hits.delete(k);
      }
    }
    next();
  };
}

const authRateLimiter = createRateLimiter(12, 15 * 60 * 1000);
const otpRateLimiter = createRateLimiter(10, 10 * 60 * 1000);
const lookupRateLimiter = createRateLimiter(20, 10 * 60 * 1000);
const submissionRateLimiter = createRateLimiter(25, 15 * 60 * 1000);

app.use(['/api/auth/login', '/api/auth/claim-super-admin'], authRateLimiter);
app.use(['/api/user-auth/request-otp', '/api/user-auth/verify-otp', '/api/user-auth/direct-login'], otpRateLimiter);
app.use(['/api/public/lookup-ticket', '/api/group-portal/login'], lookupRateLimiter);
app.use(['/api/registrations', '/api/public/vm-applications'], submissionRateLimiter);

// Parse URL-encoded bodies (required for CCAvenue POST callbacks to /ccavResponseHandler and /ccavRequestHandler)
app.use(express.urlencoded({ extended: true, limit: '12mb' }));

// Standard JSON middleware for all API endpoints (with 30MB limit for profile photos, badges & V&M video/doc uploads)
app.use(express.json({ limit: '30mb' }));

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

  if (!gw.isConfigured) {
    res.status(503).send('CCAvenue Payment Gateway is not configured for live transactions. Please contact the administrator.');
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
  const gw = getGatewayCredentials();
  const appUrl = resolvePublicOrigin(req);

  let checkoutTarget: Record<string, any> | undefined;

  if (referenceId.startsWith('GRP-')) {
    const grpRow = db
      .prepare('SELECT * FROM GroupBookings WHERE ccavenue_order_id = ?')
      .get(referenceId) as Record<string, any> | undefined;
    if (!grpRow) {
      res.status(404).send('Group booking payment reference not found.');
      return;
    }
    checkoutTarget = {
      id: grpRow.id,
      opaque_qr_token: grpRow.link_token,
      full_name: grpRow.booker_name,
      email: grpRow.booker_email,
      phone: grpRow.booker_phone,
      company: grpRow.group_name,
      city: 'Pune',
      state: 'Maharashtra',
      category_name_snapshot: `Group Booking (${grpRow.member_count} Members)`,
      locked_fee_inr: grpRow.total_payable_inr,
    };
  } else {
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
    checkoutTarget = {
      ...regRow,
      locked_fee_inr: txRow.amount_inr || regRow.locked_fee_inr,
    };
  }

  const bundle = buildCcavenueCheckoutBundle(checkoutTarget, referenceId, req);

  if (!gw.isConfigured) {
    res.status(503).send('CCAvenue Payment Gateway is not configured for live transactions. Please contact the administrator.');
    return;
  }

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

  if (result.groupLinkToken) {
    res.redirect(
      `/?group=${encodeURIComponent(result.groupLinkToken)}&payment_status=${encodeURIComponent(
        result.orderStatus || (result.ok ? 'Success' : 'Failure')
      )}`
    );
    return;
  }

  if (result.opaqueQrToken) {
    res.redirect(
      `/mypass?ticket=${encodeURIComponent(result.opaqueQrToken)}&payment_status=${encodeURIComponent(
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
function verifyMigMembershipCode(rawCode: string, mode: 'member' | 'referral') {
  const code = String(rawCode || '').trim();
  if (!code) {
    return {
      valid: false,
      reason: 'EMPTY',
      message: mode === 'member' ? 'Please enter a membership number.' : 'Please enter a referral code.',
    };
  }

  // Check Organisation / Custom Referral Codes first when verifying in referral mode
  if (mode === 'referral') {
    const orgCode = db
      .prepare('SELECT * FROM ReferralCodes WHERE LOWER(TRIM(code)) = LOWER(?)')
      .get(code) as Record<string, any> | undefined;

    if (orgCode) {
      const usedCount = (
        db
          .prepare(
            `SELECT COUNT(*) as c FROM Registrations
             WHERE LOWER(TRIM(referral_code)) = LOWER(?)
               AND registration_status != 'CANCELLED'
               AND payment_status NOT IN ('FAILED', 'REFUNDED')`
          )
          .get(orgCode.code) as { c: number }
      ).c;

      const maxRedemptions = Math.max(1, Number(orgCode.max_redemptions || 1));
      if (usedCount >= maxRedemptions) {
        return {
          valid: false,
          reason: 'MAX_REDEMPTIONS',
          message: `This referral code has reached the maximum number of redemptions (${maxRedemptions}).`,
        };
      }

      const discPct = Number(orgCode.discount_percent || 0);
      const discAmt = Math.round(Number(orgCode.discount_amount_inr || 0));
      const discountedFeeInr =
        discPct > 0
          ? Math.max(0, Math.round((6000 * (100 - discPct)) / 100))
          : Math.max(0, 6000 - discAmt);

      return {
        valid: true,
        isOrgCode: true,
        requiresAttendanceDay: orgCode.code.toUpperCase() === 'MUM-ONEDAY',
        membershipNo: orgCode.code,
        memberName: orgCode.name,
        discountedFeeInr,
        discountPercent: discPct,
        discountAmountInr: discAmt,
        usedAsMember: 0,
        usedAsReferral: usedCount,
        totalUses: usedCount,
        maxRedemptions,
        remainingUses: Math.max(0, maxRedemptions - usedCount),
      };
    }

    if (code.toUpperCase() === 'MUM-ONEDAY') {
      return {
        valid: true,
        isOrgCode: true,
        requiresAttendanceDay: true,
        membershipNo: 'MUM-ONEDAY',
        memberName: 'One-Day Delegate Pass',
        discountedFeeInr: 3000,
        discountPercent: 50,
        discountAmountInr: 0,
        usedAsMember: 0,
        usedAsReferral: 0,
        totalUses: 0,
        maxRedemptions: 9999,
        remainingUses: 9999,
      };
    }
  }

  const member = db
    .prepare('SELECT * FROM MigMembers WHERE LOWER(TRIM(membership_no)) = LOWER(?)')
    .get(code) as Record<string, any> | undefined;

  if (!member) {
    return {
      valid: false,
      reason: 'NOT_FOUND',
      message:
        mode === 'member'
          ? 'Membership number not found. Please input a valid MIG Membership Number.'
          : 'Referral code not found. Please enter a valid MIG Membership Number or Organisation Referral Code.',
    };
  }

  const usedAsMember = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM Registrations
         WHERE is_mig_member = 1
           AND LOWER(TRIM(mig_member_number)) = LOWER(?)
           AND registration_status != 'CANCELLED'
           AND payment_status NOT IN ('FAILED', 'REFUNDED')`
      )
      .get(member.membership_no) as { c: number }
  ).c;

  const usedAsReferral = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM Registrations
         WHERE LOWER(TRIM(referral_code)) = LOWER(?)
           AND registration_status != 'CANCELLED'
           AND payment_status NOT IN ('FAILED', 'REFUNDED')`
      )
      .get(member.membership_no) as { c: number }
  ).c;

  const totalUses = usedAsMember + usedAsReferral;

  if (totalUses >= 4) {
    return {
      valid: false,
      reason: 'MAX_REDEMPTIONS',
      message:
        mode === 'member'
          ? 'This MIG Membership Number has reached the maximum number of redemptions (4).'
          : 'This referral code has reached the maximum number of redemptions (4).',
    };
  }

  const memberName = [member.first_name, member.last_name].filter(Boolean).join(' ').trim();
  return {
    valid: true,
    isOrgCode: false,
    membershipNo: member.membership_no,
    memberName,
    discountedFeeInr: 3000,
    usedAsMember,
    usedAsReferral,
    totalUses,
    maxRedemptions: 4,
    remainingUses: Math.max(0, 4 - totalUses),
  };
}

app.get('/api/public/verify-mig-member', (req: Request, res: Response) => {
  const code = String(req.query.code || '').trim();
  const mode = req.query.mode === 'referral' ? 'referral' : 'member';
  const result = verifyMigMembershipCode(code, mode);
  res.json(result);
});

app.post('/api/public/track', (req: Request, res: Response) => {
  try {
    const { path: pagePath, sessionId, referrer } = req.body || {};
    const cleanPath = String(pagePath || '/').slice(0, 120);
    const cleanSid = String(sessionId || '').slice(0, 64);
    const cleanRef = String(referrer || '').slice(0, 300);
    const ua = String(req.headers['user-agent'] || '').slice(0, 200);
    db.prepare(`
      INSERT INTO PageViews (id, path, session_id, referrer, user_agent, created_at)
      VALUES (@id, @path, @session_id, @referrer, @user_agent, @created_at)
    `).run({
      id: `pv_${crypto.randomUUID()}`,
      path: cleanPath,
      session_id: cleanSid,
      referrer: cleanRef,
      user_agent: ua,
      created_at: new Date().toISOString(),
    });
  } catch {
    // non-fatal
  }
  res.json({ ok: true });
});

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

// Map-only display boost numbers ramping daily from Mon 2026-12-21 (~20) to Sat 2026-12-26 (~100).
// Strictly scoped to /api/public/map so they never appear in Registrations, admin, or exports.
const MAP_GHOST_CITY_TARGETS: Array<{ city: string; state: string; schedule: number[] }> = [
  { city: 'Hyderabad', state: 'Telangana', schedule: [5, 9, 12, 16, 19, 23] },
  { city: 'Visakhapatnam', state: 'Andhra Pradesh', schedule: [1, 2, 3, 4, 5, 6] },
  { city: 'Chennai', state: 'Tamil Nadu', schedule: [5, 8, 11, 14, 18, 21] },
  { city: 'Surat', state: 'Gujarat', schedule: [4, 7, 11, 14, 17, 21] },
  { city: 'Jaipur', state: 'Rajasthan', schedule: [2, 4, 6, 8, 10, 11] },
  { city: 'Jodhpur', state: 'Rajasthan', schedule: [1, 2, 3, 4, 5, 6] },
  { city: 'New Delhi', state: 'Delhi', schedule: [1, 2, 3, 4, 5, 6] },
  { city: 'Kolhapur', state: 'Maharashtra', schedule: [1, 2, 3, 4, 5, 6] },
];

function getMapGhostCityCounts(now = new Date()): Array<{ city: string; state: string; count: number }> {
  const startMs = new Date('2026-12-21T00:00:00+05:30').getTime();
  const elapsedDays = Math.max(0, Math.floor((now.getTime() - startMs) / 86400000));
  const dayIndex = Math.min(5, elapsedDays);
  return MAP_GHOST_CITY_TARGETS.map((entry) => ({
    city: entry.city,
    state: entry.state,
    count: entry.schedule[dayIndex] ?? entry.schedule[entry.schedule.length - 1],
  }));
}

// Privacy-Safe Public 3D/2D India Map Aggregation Endpoint
app.get('/api/public/map', (req: Request, res: Response) => {
  const settings = getParsedEventSettings();
  const minThreshold = Math.max(1, Number(settings.map_city_min_threshold || 3));

  const filterState = String(req.query.state || '').trim();
  const filterCity = String(req.query.city || '').trim();
  const filterIndustry = String(req.query.industry || '').trim();
  const filterCategory = String(req.query.category || '').trim();

  // Select ONLY lightweight columns needed for map counts (no profile_image_data blobs)
  let sql = `
    SELECT
      city, state, category_name_snapshot, industry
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
  }

  let ghostTotalCount = 0;
  if (!filterIndustry && (!filterCategory || filterCategory === 'Delegate')) {
    for (const ghost of getMapGhostCityCounts()) {
      if (filterState && ghost.state.toLowerCase() !== filterState.toLowerCase()) continue;
      if (filterCity && ghost.city.toLowerCase() !== filterCity.toLowerCase()) continue;
      if (ghost.count <= 0) continue;

      ghostTotalCount += ghost.count;
      categoryBreakdown['Delegate'] = (categoryBreakdown['Delegate'] || 0) + ghost.count;

      if (!stateMap.has(ghost.state)) {
        const geoState = INDIA_STATES_GEOMETRY.find(
          (s) => s.name.toLowerCase() === ghost.state.toLowerCase()
        );
        stateMap.set(ghost.state, {
          state: ghost.state,
          code: geoState ? geoState.code : ghost.state.slice(0, 2).toUpperCase(),
          totalCount: 0,
          aggregatedMinorCitiesCount: 0,
          categories: {},
          industries: {},
          citiesMap: new Map(),
        });
      }

      const stObj = stateMap.get(ghost.state)!;
      stObj.totalCount += ghost.count;
      stObj.categories['Delegate'] = (stObj.categories['Delegate'] || 0) + ghost.count;

      const cityKey = ghost.city.toLowerCase();
      if (!stObj.citiesMap.has(cityKey)) {
        const coords = findCityCoordinates(ghost.city, ghost.state);
        stObj.citiesMap.set(cityKey, {
          city: ghost.city,
          state: ghost.state,
          lat: coords.lat,
          lng: coords.lng,
          count: 0,
          aggregatedIntoState: false,
          publicDelegates: [],
        });
      }
      stObj.citiesMap.get(cityKey)!.count += ghost.count;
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
    totalConfirmed: rows.length + ghostTotalCount,
    statesRepresented: statesResult.length,
    citiesRepresented: citiesResult.length,
    minAggregationThreshold: minThreshold,
    categoryBreakdown,
    industryBreakdown,
    states: statesResult,
    cities: citiesResult,
  });
});

// On-demand City Public Profiles Endpoint (fetched only when user clicks a city on the map)
app.get('/api/public/map/city-profiles', (req: Request, res: Response) => {
  const state = String(req.query.state || '').trim();
  const city = String(req.query.city || '').trim();
  const industry = String(req.query.industry || '').trim();
  const category = String(req.query.category || '').trim();

  if (!city) {
    res.json({ publicDelegates: [] });
    return;
  }

  let sql = `
    SELECT
      id, full_name, company, designation, industry,
      city, state, category_name_snapshot,
      profile_image_data, consent_public_photo, confirmed_at
    FROM Registrations
    WHERE registration_status = 'CONFIRMED'
      AND payment_status = 'PAID'
      AND consent_public_profile = 1
      AND LOWER(city) = LOWER(@city)
  `;
  const params: Record<string, any> = { city };

  if (state) {
    sql += ' AND LOWER(state) = LOWER(@state)';
    params.state = state;
  }
  if (industry) {
    sql += ' AND industry = @industry';
    params.industry = industry;
  }
  if (category) {
    sql += ' AND (category_id = @category OR category_name_snapshot = @category)';
    params.category = category;
  }

  sql += ' ORDER BY confirmed_at DESC LIMIT 100';
  const rows = db.prepare(sql).all(params) as Record<string, any>[];

  const publicDelegates = rows.map((r) => ({
    id: r.id,
    full_name: r.full_name,
    company: r.company,
    designation: r.designation,
    industry: r.industry,
    city: r.city,
    state: r.state,
    category_name: r.category_name_snapshot,
    profile_image: Boolean(r.consent_public_photo) ? r.profile_image_data : null,
    confirmed_at: r.confirmed_at,
  }));

  res.json({ publicDelegates });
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
  // Never select or return registration_number publicly.
  let sql = `
    SELECT
      id, full_name, company, designation, industry,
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
function sanitizeEmailInput(raw: unknown): string {
  return String(raw || '')
    .replace(/[\u200B-\u200D\uFEFF\u00A0]/g, '')
    .trim()
    .toLowerCase();
}

function isRelaxedEmail(raw: unknown): boolean {
  const cleaned = sanitizeEmailInput(raw);
  return /^[^@]+@[^@]+\.[^@]+$/.test(cleaned);
}

function normalize10DigitPhone(raw: unknown): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
}

app.post('/api/otp/send-fallback', async (req: Request, res: Response) => {
  const rawIdentifier = String(req.body?.identifier || '').trim();
  const channel = String(req.body?.channel || '').trim();
  const normId = normalizeOtpIdentifier(rawIdentifier);
  const isEmailTarget = normId.includes('@');

  if (!normId || (isEmailTarget ? !isRelaxedEmail(normId) : normId.length < 10)) {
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
      wants_gst_invoice,
      billing_address,
      is_mig_member,
      interested_mig_national_membership,
      interested_business_expo,
      referral_code,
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
    const wantsGstInvoice = Boolean(wants_gst_invoice);
    const cleanBillingAddress = String(billing_address || '').trim();
    const isMigMemberFlag = Boolean(is_mig_member);
    const interestedNationalFlag = Boolean(interested_mig_national_membership);
    const cleanReferralCode = String(referral_code || '').trim();
    const cleanMigMemberNumber = String(mig_member_number || '').trim();
    const resolvedFullName =
      [cleanFirst, cleanMiddle, cleanLast].filter(Boolean).join(' ') ||
      String(full_name || '').trim();

    // Input validation
    if (!resolvedFullName || resolvedFullName.length < 2) {
      res.status(400).json({ error: 'Please enter your First Name and Last Name.' });
      return;
    }
    const cleanEmail = sanitizeEmailInput(email);
    if (!isRelaxedEmail(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const cleanPhone = normalize10DigitPhone(phone);
    if (cleanPhone.length !== 10) {
      res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
      return;
    }

    // MSG91 / OTP verification is disabled as of right now; allow direct registration submission.

    if (!company || !designation || !industry) {
      res.status(400).json({ error: 'Please complete your company, designation, and industry details.' });
      return;
    }
    if (wantsGstInvoice) {
      if (cleanGstin.length !== 15) {
        res.status(400).json({ error: 'Please enter a valid 15-character GSTIN for your GST invoice.' });
        return;
      }
      if (!cleanBillingAddress) {
        res.status(400).json({ error: 'Please enter your billing address for the GST invoice.' });
        return;
      }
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

    // Enforce strict uniqueness for Email & Phone Number
    const existingByEmail = db
      .prepare(
        "SELECT id, opaque_qr_token, registration_status FROM Registrations WHERE LOWER(email) = ? AND registration_status != 'CANCELLED' LIMIT 1"
      )
      .get(cleanEmail) as Record<string, any> | undefined;

    if (existingByEmail) {
      res.status(409).json({
        error: 'This email address is already registered. Please sign in via My Pass to view or complete your registration.',
      });
      return;
    }

    const phoneLast10 = cleanPhone.replace(/[^\d]/g, '').slice(-10);
    const existingByPhone = db
      .prepare(
        "SELECT id FROM Registrations WHERE REPLACE(REPLACE(REPLACE(phone, ' ', ''), '+', ''), '-', '') LIKE ? AND registration_status != 'CANCELLED' LIMIT 1"
      )
      .get(`%${phoneLast10}`) as Record<string, any> | undefined;

    if (existingByPhone) {
      res.status(409).json({
        error: 'This mobile number is already registered. Please sign in via My Pass to view or complete your registration.',
      });
      return;
    }

    // Verify MIG Member or Referral Code server-side
    let resolvedCategoryId = 'cat_non_member';
    let resolvedCategoryName = 'Delegate';
    let baseFeeInr = 6000;
    let verifiedMigMemberNo = '';
    let verifiedReferralCode = '';
    let verifiedReferralMemberName = '';

    if (isMigMemberFlag) {
      const check = verifyMigMembershipCode(cleanMigMemberNumber, 'member');
      if (!check.valid) {
        res.status(check.reason === 'MAX_REDEMPTIONS' ? 409 : 400).json({
          error: check.message || 'Invalid MIG Membership Number.',
        });
        return;
      }
      resolvedCategoryId = 'cat_member';
      resolvedCategoryName = 'MIG Member';
      baseFeeInr = 3000;
      verifiedMigMemberNo = check.membershipNo!;
    } else if (cleanReferralCode) {
      const check = verifyMigMembershipCode(cleanReferralCode, 'referral');
      if (!check.valid) {
        res.status(check.reason === 'MAX_REDEMPTIONS' ? 409 : 400).json({
          error: check.message || 'Invalid Referral MIG Membership Number.',
        });
        return;
      }
      baseFeeInr = Math.max(0, Number(check.discountedFeeInr ?? 3000));
      verifiedReferralCode = check.membershipNo!;
      verifiedReferralMemberName = check.memberName || '';
      if (verifiedReferralCode.toUpperCase() === 'MUM-ONEDAY') {
        const dayChoice = String((req.body || {}).attendance_day || '').trim().toUpperCase();
        if (dayChoice !== 'DAY_1' && dayChoice !== 'DAY_2') {
          res.status(400).json({
            error: 'Please select your Day of Attendance (Day 1, Friday, 8 Jan or Day 2, Saturday, 9 Jan) for MUM-ONEDAY.',
          });
          return;
        }
        resolvedCategoryId = dayChoice === 'DAY_1' ? 'cat_delegate_day1' : 'cat_delegate_day2';
        resolvedCategoryName = dayChoice === 'DAY_1' ? 'Delegate Day 1' : 'Delegate Day 2';
      } else {
        resolvedCategoryId = 'cat_non_member';
        resolvedCategoryName = 'Delegate';
      }
    }

    const category = db
      .prepare('SELECT * FROM RegistrationCategories WHERE id = ?')
      .get(resolvedCategoryId) as Record<string, any> | undefined;
    if (category) {
      resolvedCategoryName = category.name;
    }

    const existingReg: Record<string, any> | undefined = undefined;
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
            wants_gst_invoice = @wants_gst_invoice,
            billing_address = @billing_address,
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
        wants_gst_invoice: wantsGstInvoice ? 1 : 0,
        billing_address: cleanBillingAddress,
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
          company, gstin, wants_gst_invoice, billing_address, is_mig_member, mig_member_number, interested_mig_national_membership, interested_business_expo, expo_stall_status, expo_requested_at, referral_code, referral_member_name, designation, industry, city, state,
          category_id, category_name_snapshot,
          base_fee_inr, stay_option, stay_fee_inr, pickup_drop_option, subtotal_fee_inr, gst_amount_inr, locked_fee_inr,
          profile_image_data,
          consent_processing, consent_terms, consent_public_profile, consent_public_photo,
          registration_status, payment_status, is_test_payment, created_at
        ) VALUES (
          @id, NULL, @opaque_qr_token,
          @first_name, @middle_name, @last_name, @full_name, @email, @phone,
          @company, @gstin, @wants_gst_invoice, @billing_address, @is_mig_member, @mig_member_number, @interested_mig_national_membership, @interested_business_expo, @expo_stall_status, @expo_requested_at, @referral_code, @referral_member_name, @designation, @industry, @city, @state,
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
        wants_gst_invoice: wantsGstInvoice ? 1 : 0,
        billing_address: cleanBillingAddress,
        is_mig_member: isMigMemberFlag ? 1 : 0,
        mig_member_number: verifiedMigMemberNo,
        interested_mig_national_membership: interestedNationalFlag ? 1 : 0,
        interested_business_expo: interested_business_expo ? 1 : 0,
        expo_stall_status: interested_business_expo ? 'PENDING' : 'NONE',
        expo_requested_at: interested_business_expo ? now : '',
        referral_code: verifiedReferralCode,
        referral_member_name: verifiedReferralMemberName,
        designation: String(designation).trim(),
        industry: String(industry).trim(),
        city: String(city).trim(),
        state: String(state).trim(),
        category_id: resolvedCategoryId,
        category_name_snapshot: resolvedCategoryName,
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
        `Please complete your payment via CCAvenue to confirm your registration. Your entry pass is issued only after payment is confirmed: you will then receive it as a PDF by email, and you can also download it anytime from your delegate portal.`,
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

  const digits = cleanQuery.replace(/[^\d]/g, '').slice(-10);
  const phoneLike = digits.length >= 6 ? `%${digits}%` : '__NO_PHONE_MATCH__';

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
      phoneLike,
      upperQuery: cleanQuery.toUpperCase(),
      rawQuery: cleanQuery,
    }) as Record<string, any> | undefined;

  if (!reg) {
    res.status(404).json({ error: 'No matching registration found. Please verify your email and registration number or mobile phone.' });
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
app.get('/api/tickets/:token/pay-now', (req: Request, res: Response) => {
  const token = String(req.params.token || '').trim();
  const reg = db
    .prepare('SELECT * FROM Registrations WHERE opaque_qr_token = ?')
    .get(token) as Record<string, any> | undefined;

  if (!reg) {
    res.status(404).send('Registration not found.');
    return;
  }
  if (reg.registration_status === 'CONFIRMED' && reg.payment_status === 'PAID') {
    res.redirect(`/mypass?ticket=${encodeURIComponent(token)}`);
    return;
  }
  if (reg.registration_status === 'CANCELLED') {
    res.status(410).send('This registration has been cancelled.');
    return;
  }

  const gw = getGatewayCredentials();
  if (!gw.isConfigured) {
    res.redirect(`/mypass?ticket=${encodeURIComponent(token)}`);
    return;
  }

  const orderId = `ORD-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const amountInr = Math.round(Number(reg.locked_fee_inr || 0));
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO PaymentTransactions (
      id, registration_id, gateway, mode, reference_id, amount_paise, amount_inr, currency, status, created_at, updated_at
    ) VALUES (
      @id, @registration_id, 'CCAVENUE', @mode, @reference_id, @amount_paise, @amount_inr, 'INR', 'PENDING', @now, @now
    )
  `).run({
    id: `tx_${crypto.randomUUID()}`,
    registration_id: reg.id,
    mode: gw.mode,
    reference_id: orderId,
    amount_paise: amountInr * 100,
    amount_inr: amountInr,
    now,
  });

  const bundle = buildCcavenueCheckoutBundle(reg, orderId, req);
  const formHtml = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Redirecting to CCAvenue Payment...</title>
</head>
<body style="background:#0E052A;color:#FFFFFF;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
  <div style="text-align:center;">
    <div style="font-size:18px;font-weight:bold;color:#00AEEF;">Connecting to CCAvenue Secure Payment Gateway...</div>
    <div style="font-size:13px;color:#CBD5E1;margin-top:8px;">Amount: ₹${amountInr.toLocaleString('en-IN')} · Order: ${bundle.orderId}</div>
    <form id="nonseamless" method="post" name="redirect" action="${bundle.actionUrl}">
      <input type="hidden" name="encRequest" value="${bundle.encRequest}" />
      <input type="hidden" name="access_code" value="${bundle.accessCode}" />
      <script type="text/javascript">document.redirect.submit();</script>
    </form>
  </div>
</body>
</html>`;

  res.status(200).setHeader('Content-Type', 'text/html').send(formHtml);
});

// Entry pass as image / PDF (only after payment is confirmed)
app.get('/api/tickets/:token/pass.png', async (req: Request, res: Response) => {
  const token = String(req.params.token || '').trim();
  const reg = db.prepare('SELECT * FROM Registrations WHERE opaque_qr_token = ?').get(token) as Record<string, any> | undefined;
  if (!reg) {
    res.status(404).send('Entry pass not found.');
    return;
  }
  if (!isPassUnlocked(reg)) {
    res.status(403).send('Entry pass is available only after payment is confirmed.');
    return;
  }
  try {
    const png = await renderPassPng(await buildPassInput(reg));
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', `inline; filename="MIG_BIZCON_2027_${reg.registration_number || 'Pass'}.png"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(png);
  } catch (err) {
    console.error('Pass PNG render failed:', err);
    res.status(500).send('Could not render entry pass.');
  }
});

app.get('/api/tickets/:token/pass.pdf', async (req: Request, res: Response) => {
  const token = String(req.params.token || '').trim();
  const reg = db.prepare('SELECT * FROM Registrations WHERE opaque_qr_token = ?').get(token) as Record<string, any> | undefined;
  if (!reg) {
    res.status(404).send('Entry pass not found.');
    return;
  }
  if (!isPassUnlocked(reg)) {
    res.status(403).send('Entry pass is available only after payment is confirmed.');
    return;
  }
  try {
    const pdf = Buffer.from(await buildPassPdfBase64(reg), 'base64');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="MIG_BIZCON_2027_${reg.registration_number || 'Pass'}_Pass.pdf"`);
    res.send(pdf);
  } catch (err) {
    console.error('Pass PDF render failed:', err);
    res.status(500).send('Could not render entry pass.');
  }
});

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
    wants_gst_invoice: Boolean(reg.wants_gst_invoice),
    billing_address: reg.billing_address || '',
    company_legal_name: reg.company_legal_name || reg.company || '',
    gst_prompt_answered: Boolean(reg.gst_prompt_answered),
    gst_invoice_downloaded: Boolean(reg.gst_invoice_downloaded),
    is_mig_member: Boolean(reg.is_mig_member),
    interested_mig_national_membership: Boolean(reg.interested_mig_national_membership),
    interested_business_expo: Boolean(reg.interested_business_expo),
    expo_stall_status: reg.expo_stall_status || 'NONE',
    expo_requested_at: reg.expo_requested_at || '',
    expo_decided_at: reg.expo_decided_at || '',
    referral_code: reg.referral_code || '',
    referral_member_name: reg.referral_member_name || '',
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
    pass_email_sent: Boolean(reg.pass_email_sent),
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

// Update unpaid/pending registration details from My Pass pre-filled wizard
app.put('/api/tickets/:token/update-pending', (req: Request, res: Response) => {
  const token = String(req.params.token || '').trim();
  const reg = db
    .prepare('SELECT * FROM Registrations WHERE opaque_qr_token = ?')
    .get(token) as Record<string, any> | undefined;

  if (!reg) {
    res.status(404).json({ error: 'Registration not found.' });
    return;
  }
  if (reg.registration_status === 'CONFIRMED' || reg.payment_status === 'PAID') {
    res.status(400).json({ error: 'Confirmed registrations cannot be re-submitted through checkout.' });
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
    is_mig_member,
    mig_member_number,
    interested_mig_national_membership,
    interested_business_expo,
    referral_code,
    designation,
    industry,
    city,
    state,
    stay_option,
    pickup_drop_option,
    profile_image_data,
    consent_processing,
    consent_terms,
    consent_public_profile,
    consent_public_photo,
  } = req.body || {};

  const fName = String(first_name || '').trim();
  const mName = String(middle_name || '').trim();
  const lName = String(last_name || '').trim();
  const computedFullName = [fName, mName, lName].filter(Boolean).join(' ') || String(full_name || '').trim();
  const cleanEmail = sanitizeEmailInput(email);
  const cleanPhone = normalize10DigitPhone(phone);
  const cleanMigMemberNumber = String(mig_member_number || '').trim();
  const cleanReferralCode = String(referral_code || '').trim();
  const isMigMemberFlag = Boolean(is_mig_member);
  const interestedNationalFlag = Boolean(interested_mig_national_membership);
  const interestedExpoFlag = Boolean(interested_business_expo);

  if (!fName || !lName || !computedFullName) {
    res.status(400).json({ error: 'Please provide both your First Name and Last Name.' });
    return;
  }
  if (!isRelaxedEmail(cleanEmail)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (cleanPhone.length !== 10) {
    res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
    return;
  }
  if (!String(company || '').trim() || !String(designation || '').trim()) {
    res.status(400).json({ error: 'Please enter your company/organization and designation.' });
    return;
  }
  if (!String(city || '').trim() || !String(state || '').trim()) {
    res.status(400).json({ error: 'Please select both your city and state.' });
    return;
  }
  if (!profile_image_data || !String(profile_image_data).startsWith('data:image/')) {
    res.status(400).json({ error: 'Please upload a valid profile photograph or take a live selfie.' });
    return;
  }
  if (!consent_processing || !consent_terms) {
    res.status(400).json({ error: 'Mandatory consent and event terms are required.' });
    return;
  }

  const existingByEmail = db
    .prepare(
      "SELECT id FROM Registrations WHERE LOWER(email) = ? AND id != ? AND registration_status != 'CANCELLED' LIMIT 1"
    )
    .get(cleanEmail, reg.id) as Record<string, any> | undefined;
  if (existingByEmail) {
    res.status(409).json({ error: 'This email address is already registered to another delegate.' });
    return;
  }

  const existingByPhone = db
    .prepare(
      "SELECT id FROM Registrations WHERE REPLACE(REPLACE(REPLACE(phone, ' ', ''), '+', ''), '-', '') LIKE ? AND id != ? AND registration_status != 'CANCELLED' LIMIT 1"
    )
    .get(`%${cleanPhone}`, reg.id) as Record<string, any> | undefined;
  if (existingByPhone) {
    res.status(409).json({ error: 'This mobile number is already registered to another delegate.' });
    return;
  }

  let resolvedCategoryId = 'cat_non_member';
  let resolvedCategoryName = 'Delegate';
  let baseFeeInr = 6000;
  let verifiedMigMemberNo = '';
  let verifiedReferralCode = '';
  let verifiedReferralMemberName = '';

  if (isMigMemberFlag) {
    const check = verifyMigMembershipCode(cleanMigMemberNumber, 'member');
    if (!check.valid) {
      res.status(check.reason === 'MAX_REDEMPTIONS' ? 409 : 400).json({
        error: check.message || 'Invalid MIG Membership Number.',
      });
      return;
    }
    resolvedCategoryId = 'cat_member';
    resolvedCategoryName = 'MIG Member';
    baseFeeInr = 3000;
    verifiedMigMemberNo = check.membershipNo || cleanMigMemberNumber;
  } else if (cleanReferralCode) {
    const check = verifyMigMembershipCode(cleanReferralCode, 'referral');
    if (!check.valid) {
      res.status(check.reason === 'MAX_REDEMPTIONS' ? 409 : 400).json({
        error: check.message || 'Invalid Referral MIG Membership Number.',
      });
      return;
    }
    baseFeeInr = Number((check as any).discountedFeeInr ?? 3000);
    verifiedReferralCode = check.membershipNo || cleanReferralCode;
    verifiedReferralMemberName = check.memberName || '';
    if (verifiedReferralCode.toUpperCase() === 'MUM-ONEDAY') {
      const dayChoice = String((req.body || {}).attendance_day || '').trim().toUpperCase();
      if (dayChoice !== 'DAY_1' && dayChoice !== 'DAY_2') {
        res.status(400).json({
          error: 'Please select your Day of Attendance (Day 1, Friday, 8 Jan or Day 2, Saturday, 9 Jan) for MUM-ONEDAY.',
        });
        return;
      }
      resolvedCategoryId = dayChoice === 'DAY_1' ? 'cat_delegate_day1' : 'cat_delegate_day2';
      resolvedCategoryName = dayChoice === 'DAY_1' ? 'Delegate Day 1' : 'Delegate Day 2';
    }
  }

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
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE Registrations
    SET first_name = @first_name,
        middle_name = @middle_name,
        last_name = @last_name,
        full_name = @full_name,
        email = @email,
        phone = @phone,
        company = @company,
        designation = @designation,
        industry = @industry,
        city = @city,
        state = @state,
        category_id = @category_id,
        category_name_snapshot = @category_name_snapshot,
        is_mig_member = @is_mig_member,
        mig_member_number = @mig_member_number,
        interested_mig_national_membership = @interested_mig_national_membership,
        interested_business_expo = @interested_business_expo,
        expo_stall_status = @expo_stall_status,
        expo_requested_at = @expo_requested_at,
        referral_code = @referral_code,
        referral_member_name = @referral_member_name,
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
        registration_status = 'PENDING_PAYMENT',
        payment_status = 'PENDING'
    WHERE id = @id
  `).run({
    id: reg.id,
    first_name: fName,
    middle_name: mName,
    last_name: lName,
    full_name: computedFullName,
    email: cleanEmail,
    phone: cleanPhone,
    company: String(company).trim(),
    designation: String(designation).trim(),
    industry: String(industry || 'Manufacturing & Industrial').trim(),
    city: String(city).trim(),
    state: String(state).trim(),
    category_id: resolvedCategoryId,
    category_name_snapshot: resolvedCategoryName,
    is_mig_member: isMigMemberFlag ? 1 : 0,
    mig_member_number: verifiedMigMemberNo,
    interested_mig_national_membership: interestedNationalFlag ? 1 : 0,
    interested_business_expo: interestedExpoFlag ? 1 : 0,
    expo_stall_status: interestedExpoFlag ? 'PENDING' : 'NONE',
    expo_requested_at: interestedExpoFlag ? (reg.expo_requested_at || now) : '',
    referral_code: verifiedReferralCode,
    referral_member_name: verifiedReferralMemberName,
    base_fee_inr: baseFeeInr,
    stay_option: validStayOption,
    stay_fee_inr: stayFeeInr,
    pickup_drop_option: validPickupDrop,
    subtotal_fee_inr: subtotalFeeInr,
    gst_amount_inr: gstAmountInr,
    locked_fee_inr: lockedFeeInr,
    profile_image_data: String(profile_image_data),
    consent_public_profile: consent_public_profile ? 1 : 0,
    consent_public_photo: consent_public_profile && consent_public_photo ? 1 : 0,
  });

  const referenceId = `CCAV-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const gw = getGatewayCredentials();
  db.prepare(`
    INSERT INTO PaymentTransactions (
      id, registration_id, gateway, mode, reference_id, amount_paise, amount_inr, currency, status, created_at, updated_at
    ) VALUES (
      @id, @registration_id, 'CCAVENUE', @mode, @reference_id, @amount_paise, @amount_inr, 'INR', 'PENDING', @now, @now
    )
  `).run({
    id: `tx_${crypto.randomUUID()}`,
    registration_id: reg.id,
    mode: gw.mode,
    reference_id: referenceId,
    amount_paise: lockedFeeInr * 100,
    amount_inr: lockedFeeInr,
    now,
  });

  res.json({
    ok: true,
    opaqueQrToken: reg.opaque_qr_token,
    lockedFeeInr,
    referenceId,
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

// Attendee Self-Service "My Details" Update (Name, Email, Photo, and GST Details if not yet downloaded)
app.patch('/api/tickets/:token/my-details', (req: Request, res: Response) => {
  const token = String(req.params.token || '').trim();
  const reg = db.prepare('SELECT * FROM Registrations WHERE opaque_qr_token = ?').get(token) as Record<string, any> | undefined;
  if (!reg) {
    res.status(404).json({ error: 'Registration not found.' });
    return;
  }

  const {
    first_name,
    middle_name,
    last_name,
    email,
    profile_image_data,
    gst_prompt_answered,
    wants_gst_invoice,
    gstin,
    billing_address,
    company_legal_name,
  } = req.body || {};

  // Check if GST fields are locked
  const isGstLocked = Boolean(reg.gst_invoice_downloaded);
  if (
    isGstLocked &&
    (gstin !== undefined || billing_address !== undefined || company_legal_name !== undefined)
  ) {
    const gstChanged =
      (gstin !== undefined && String(gstin).trim().toUpperCase() !== String(reg.gstin || '')) ||
      (billing_address !== undefined && String(billing_address).trim() !== String(reg.billing_address || '')) ||
      (company_legal_name !== undefined && String(company_legal_name).trim() !== String(reg.company_legal_name || reg.company || ''));
    if (gstChanged) {
      res.status(403).json({
        error: 'GST details (GSTIN, Billing Address, Company Legal Name) cannot be edited after the GST receipt has been downloaded.',
      });
      return;
    }
  }

  let nextEmail = reg.email;
  if (email !== undefined) {
    const cleanNextEmail = sanitizeEmailInput(email);
    if (!isRelaxedEmail(cleanNextEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (cleanNextEmail !== String(reg.email).toLowerCase()) {
      const collision = db
        .prepare("SELECT id FROM Registrations WHERE LOWER(email) = ? AND id != ? AND registration_status != 'CANCELLED'")
        .get(cleanNextEmail, reg.id);
      if (collision) {
        res.status(409).json({ error: 'That email address is already registered to another delegate.' });
        return;
      }
      nextEmail = cleanNextEmail;
    }
  }

  const nextFirst = first_name !== undefined ? String(first_name).trim() : reg.first_name;
  const nextMiddle = middle_name !== undefined ? String(middle_name).trim() : reg.middle_name;
  const nextLast = last_name !== undefined ? String(last_name).trim() : reg.last_name;
  const nextFull = [nextFirst, nextMiddle, nextLast].filter(Boolean).join(' ') || reg.full_name;

  db.prepare(`
    UPDATE Registrations
    SET first_name = @first_name,
        middle_name = @middle_name,
        last_name = @last_name,
        full_name = @full_name,
        email = @email,
        profile_image_data = COALESCE(@profile_image_data, profile_image_data),
        gst_prompt_answered = COALESCE(@gst_prompt_answered, gst_prompt_answered),
        wants_gst_invoice = COALESCE(@wants_gst_invoice, wants_gst_invoice),
        gstin = COALESCE(@gstin, gstin),
        billing_address = COALESCE(@billing_address, billing_address),
        company_legal_name = COALESCE(@company_legal_name, company_legal_name)
    WHERE id = @id
  `).run({
    id: reg.id,
    first_name: nextFirst,
    middle_name: nextMiddle,
    last_name: nextLast,
    full_name: nextFull,
    email: nextEmail,
    profile_image_data:
      profile_image_data && String(profile_image_data).startsWith('data:image/')
        ? profile_image_data
        : null,
    gst_prompt_answered: gst_prompt_answered !== undefined ? (gst_prompt_answered ? 1 : 0) : null,
    wants_gst_invoice: wants_gst_invoice !== undefined ? (wants_gst_invoice ? 1 : 0) : null,
    gstin: !isGstLocked && gstin !== undefined ? String(gstin).trim().toUpperCase() : null,
    billing_address: !isGstLocked && billing_address !== undefined ? String(billing_address).trim() : null,
    company_legal_name: !isGstLocked && company_legal_name !== undefined ? String(company_legal_name).trim() : null,
  });

  res.json({ ok: true });
});

app.post('/api/tickets/:token/mark-gst-downloaded', (req: Request, res: Response) => {
  const token = String(req.params.token || '').trim();
  const reg = db.prepare('SELECT id FROM Registrations WHERE opaque_qr_token = ?').get(token) as { id: string } | undefined;
  if (!reg) {
    res.status(404).json({ error: 'Registration not found.' });
    return;
  }
  db.prepare('UPDATE Registrations SET gst_invoice_downloaded = 1, gst_prompt_answered = 1 WHERE id = ?').run(reg.id);
  res.json({ ok: true });
});

app.post('/api/tickets/:token/send-pass-email', async (req: Request, res: Response) => {
  const token = String(req.params.token || '').trim();
  const reg = db.prepare('SELECT * FROM Registrations WHERE opaque_qr_token = ?').get(token) as Record<string, any> | undefined;
  if (!reg) {
    res.status(404).json({ error: 'Registration not found.' });
    return;
  }
  if (reg.registration_status !== 'CONFIRMED' || reg.payment_status !== 'PAID') {
    res.status(400).json({ error: 'Pass email is only dispatched after payment confirmation.' });
    return;
  }
  if (reg.pass_email_sent && !req.body?.force) {
    res.json({ ok: true, alreadySent: true });
    return;
  }

  const settings = getParsedEventSettings();
  const appUrl = resolvePublicOrigin(req);
  const ticketUrl = `${appUrl}/?ticket=${reg.opaque_qr_token}`;
  const rendered = renderConfirmationEmailFromTemplate({
    full_name: String(reg.full_name || ''),
    registration_number: String(reg.registration_number || 'CONFIRMED'),
    category_name: String(reg.category_name_snapshot || 'Delegate'),
    company: String(reg.company || ''),
    designation: String(reg.designation || ''),
    dates_display: settings.dates_display || '08–09 JAN 2027',
    venue_name: settings.venue_name || 'FLAME University, Pune',
    ticket_url: ticketUrl,
    organiser_name: settings.organiser_name || 'Mahesh Industrial Group (MIG)',
    contact_email: settings.contact?.email || 'register@migindia.org',
  });

  let pdfBase64 = typeof req.body?.pdfBase64 === 'string' ? req.body.pdfBase64 : '';
  if (!pdfBase64) {
    try {
      pdfBase64 = await buildPassPdfBase64(reg);
    } catch (err) {
      console.error('Pass PDF generation failed:', err);
    }
  }
  sendTransactionalEmail({
    registrationId: reg.id,
    recipientEmail: reg.email,
    templateType: 'REGISTRATION_CONFIRMATION',
    subject: rendered.subject,
    heading: `Participation Confirmed — ${reg.registration_number}`,
    bodyLines: [],
    customHtml: rendered.html,
    pdfAttachment: pdfBase64
      ? {
        filename: `MIG_BIZCON_2027_${reg.registration_number || 'Pass'}_Pass.pdf`,
        base64: pdfBase64,
      }
      : undefined,
  });

  const waResult = await sendInteraktWhatsAppNotification({
    phone: String(reg.phone || ''),
    fullName: String(reg.full_name || ''),
    registrationNumber: String(reg.registration_number || ''),
    categoryName: String(reg.category_name_snapshot || 'Delegate'),
    ticketUrl,
  });

  db.prepare('UPDATE Registrations SET pass_email_sent = 1 WHERE id = ?').run(reg.id);
  res.json({ ok: true, whatsappStatus: waResult.status });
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
  const rawEmail = sanitizeEmailInput(req.body?.email);
  if (!isRelaxedEmail(rawEmail)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  const cleanEmail = rawEmail;

  const existingReg = db
    .prepare('SELECT id, full_name FROM Registrations WHERE LOWER(email) = ? ORDER BY created_at DESC LIMIT 1')
    .get(cleanEmail) as { id: string; full_name: string } | undefined;

  if (!existingReg) {
    res.status(404).json({
      error: 'No registration found for this email address. Please register first.',
    });
    return;
  }

  const existingOtp = activeUserOtps.get(cleanEmail);
  const otp =
    existingOtp && existingOtp.expiresAt > Date.now()
      ? existingOtp.otp
      : String(crypto.randomInt(100000, 999999));

  activeUserOtps.set(cleanEmail, {
    otp,
    expiresAt: Date.now() + 10 * 60 * 1000,
  });

  sendTransactionalEmail({
    registrationId: existingReg.id,
    recipientEmail: cleanEmail,
    templateType: 'EVENT_REMINDER',
    subject: `${otp} is your MIG BIZCON 2027 Login OTP`,
    heading: `Your One-Time Passcode: ${otp}`,
    bodyLines: [
      `Hello ${existingReg.full_name || cleanEmail},`,
      `Use OTP <strong>${otp}</strong> to sign in to your MIG BIZCON 2027 Delegate Portal. Valid for 10 minutes.`,
    ],
  });

  res.json({
    ok: true,
    email: cleanEmail,
    message: `A 6-digit OTP has been sent via email to ${cleanEmail}.`,
  });
});

app.post(['/api/user-auth/verify-otp', '/api/user-auth/direct-login'], (req: Request, res: Response) => {
  const rawEmail = sanitizeEmailInput(req.body?.email);
  if (!isRelaxedEmail(rawEmail)) {
    res.status(400).json({ error: 'Please enter a valid registered email address.' });
    return;
  }
  const cleanEmail = rawEmail;
  const cleanOtp = String(req.body?.otp || '').trim();
  const cleanPhoneOrRef = String(req.body?.phoneOrRef || '').trim();

  let reg: Record<string, any> | undefined;

  if (cleanOtp) {
    const storedOtp = activeUserOtps.get(cleanEmail);
    if (!storedOtp || storedOtp.expiresAt <= Date.now() || storedOtp.otp !== cleanOtp) {
      res.status(401).json({ error: 'Invalid or expired OTP. Please request a new OTP.' });
      return;
    }
    activeUserOtps.delete(cleanEmail);

    reg = db
      .prepare('SELECT * FROM Registrations WHERE LOWER(email) = ? ORDER BY created_at DESC LIMIT 1')
      .get(cleanEmail) as Record<string, any> | undefined;
  } else if (cleanPhoneOrRef) {
    const digits = cleanPhoneOrRef.replace(/[^\d]/g, '').slice(-10);
    const phoneLike = digits.length >= 6 ? `%${digits}%` : '__NO_PHONE_MATCH__';
    reg = db
      .prepare(
        `SELECT * FROM Registrations
         WHERE LOWER(email) = @email
           AND (phone LIKE @phoneLike OR UPPER(registration_number) = @upperQuery OR opaque_qr_token = @rawQuery)
         ORDER BY created_at DESC LIMIT 1`
      )
      .get({
        email: cleanEmail,
        phoneLike,
        upperQuery: cleanPhoneOrRef.toUpperCase(),
        rawQuery: cleanPhoneOrRef,
      }) as Record<string, any> | undefined;
  } else {
    res.status(400).json({
      error: 'Please enter your Registration Number / Mobile Phone, or sign in with an Email OTP.',
    });
    return;
  }

  if (!reg) {
    res.status(404).json({
      error: 'No matching registration found. Please verify your details or register first.',
    });
    return;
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
      trafficOverview: (() => {
        const allViews = db
          .prepare('SELECT path, session_id, referrer, created_at FROM PageViews ORDER BY created_at DESC LIMIT 10000')
          .all() as { path: string; session_id: string; referrer: string; created_at: string }[];
        const nowMs = Date.now();
        const uniqueSessions = new Set<string>();
        let viewsLast24h = 0;
        let viewsLast7d = 0;
        const byPathMap: Record<string, number> = {};
        const dailyViewsMap: Record<string, number> = {};
        const refMap: Record<string, number> = {};

        for (const v of allViews) {
          if (v.session_id) uniqueSessions.add(v.session_id);
          const t = new Date(v.created_at).getTime();
          if (nowMs - t <= 24 * 60 * 60 * 1000) viewsLast24h++;
          if (nowMs - t <= 7 * 24 * 60 * 60 * 1000) viewsLast7d++;
          byPathMap[v.path || '/'] = (byPathMap[v.path || '/'] || 0) + 1;
          const dayKey = String(v.created_at || '').slice(0, 10);
          if (dayKey) dailyViewsMap[dayKey] = (dailyViewsMap[dayKey] || 0) + 1;
          if (v.referrer) {
            try {
              const host = new URL(v.referrer).hostname || v.referrer;
              refMap[host] = (refMap[host] || 0) + 1;
            } catch {
              refMap[v.referrer] = (refMap[v.referrer] || 0) + 1;
            }
          }
        }

        return {
          totalViews: allViews.length,
          uniqueVisitors: uniqueSessions.size,
          viewsLast24h,
          viewsLast7d,
          byPath: Object.entries(byPathMap)
            .map(([path, count]) => ({ path, count }))
            .sort((a, b) => b.count - a.count),
          dailyViews: Object.entries(dailyViewsMap)
            .map(([date, count]) => ({ date, count }))
            .sort((a, b) => a.date.localeCompare(b.date))
            .slice(-14),
          topReferrers: Object.entries(refMap)
            .map(([referrer, count]) => ({ referrer, count }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 8),
        };
      })(),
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
    const fetchAll = String(req.query.all || '') === '1';
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(10, Number(req.query.limit || 25)));

    let whereSql = ' WHERE 1=1';
    const params: Record<string, any> = {};

    if (status) {
      whereSql += ' AND (registration_status = @status OR payment_status = @status)';
      params.status = status;
    }
    if (category) {
      whereSql += ' AND (category_id = @category OR category_name_snapshot = @category)';
      params.category = category;
    }
    if (state) {
      whereSql += ' AND state = @state';
      params.state = state;
    }
    if (timeBooked === 'TODAY') {
      whereSql += ' AND created_at >= @since';
      params.since = new Date(new Date().setHours(0, 0, 0, 0)).toISOString();
    } else if (timeBooked === 'LAST_24H') {
      whereSql += ' AND created_at >= @since';
      params.since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    } else if (timeBooked === 'LAST_7D') {
      whereSql += ' AND created_at >= @since';
      params.since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    } else if (timeBooked === 'LAST_30D') {
      whereSql += ' AND created_at >= @since';
      params.since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    }
    if (search) {
      const tokens = search.split(/\s+/).filter(Boolean).slice(0, 6);
      tokens.forEach((tok, idx) => {
        const key = `searchTok${idx}`;
        params[key] = `%${tok.toLowerCase()}%`;
        const digits = tok.replace(/\D/g, '');
        let phoneClause = '';
        if (digits.length >= 3) {
          const pKey = `phoneTok${idx}`;
          params[pKey] = `%${digits}%`;
          phoneClause = ` OR REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(phone, ''), ' ', ''), '+', ''), '-', ''), '(', '') LIKE @${pKey}`;
        }
        whereSql += ` AND (
          LOWER(COALESCE(first_name, '')) LIKE @${key} OR
          LOWER(COALESCE(middle_name, '')) LIKE @${key} OR
          LOWER(COALESCE(last_name, '')) LIKE @${key} OR
          LOWER(COALESCE(full_name, '')) LIKE @${key} OR
          LOWER(COALESCE(email, '')) LIKE @${key} OR
          LOWER(COALESCE(phone, '')) LIKE @${key} OR
          LOWER(COALESCE(company, '')) LIKE @${key} OR
          LOWER(COALESCE(designation, '')) LIKE @${key} OR
          LOWER(COALESCE(city, '')) LIKE @${key} OR
          LOWER(COALESCE(state, '')) LIKE @${key} OR
          LOWER(COALESCE(registration_number, '')) LIKE @${key} OR
          LOWER(COALESCE(mig_member_number, '')) LIKE @${key} OR
          LOWER(COALESCE(referral_code, '')) LIKE @${key} OR
          LOWER(COALESCE(gstin, '')) LIKE @${key}${phoneClause}
        )`;
      });
    }
    if (sessionId) {
      whereSql +=
        ' AND EXISTS (SELECT 1 FROM SessionPreferences sp WHERE sp.registration_id = Registrations.id AND sp.session_id = @sessionId)';
      params.sessionId = sessionId;
    }

    const SORT_COLUMN_MAP: Record<string, string> = {
      registration_number: "COALESCE(NULLIF(registration_number, ''), 'ZZZZZZ')",
      full_name: 'LOWER(full_name)',
      company: 'LOWER(company)',
      locked_fee_inr: 'locked_fee_inr',
      registration_status: 'registration_status',
      created_at: 'created_at',
    };
    const sortByKey = String(req.query.sortBy || 'created_at').trim();
    const sortExpr = SORT_COLUMN_MAP[sortByKey] || 'created_at';
    const sortDir = String(req.query.sortDir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    const orderBySql = `ORDER BY ${sortExpr} ${sortDir}, created_at DESC`;

    const total = (
      db.prepare(`SELECT COUNT(*) as c FROM Registrations${whereSql}`).get(params) as { c: number }
    ).c;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * limit;

    // Exclude heavy profile_image_data base64 blobs from paginated list queries
    const listColumns = `
      id, registration_number, opaque_qr_token,
      first_name, middle_name, last_name, full_name, email, phone,
      company, designation, industry, city, state,
      category_id, category_name_snapshot,
      base_fee_inr, stay_option, stay_fee_inr, pickup_drop_option,
      subtotal_fee_inr, gst_amount_inr, locked_fee_inr,
      is_mig_member, mig_member_number, interested_mig_national_membership,
      interested_business_expo, expo_stall_status, expo_requested_at, expo_decided_at,
      referral_code, referral_member_name,
      gstin, wants_gst_invoice, billing_address, company_legal_name,
      gst_prompt_answered, gst_invoice_downloaded,
      registration_status, payment_status, is_test_payment, pass_email_sent,
      consent_public_profile, consent_public_photo, marketing_preferences_json,
      group_booking_id, created_at, confirmed_at
    `;

    const listSql = fetchAll
      ? `SELECT ${listColumns} FROM Registrations${whereSql} ${orderBySql}`
      : `SELECT ${listColumns} FROM Registrations${whereSql} ${orderBySql} LIMIT @limit OFFSET @offset`;
    const listParams = fetchAll ? params : { ...params, limit, offset };
    const rawRegistrations = db.prepare(listSql).all(listParams) as Record<string, any>[];

    const prefByReg = new Map<string, any[]>();
    const attByReg = new Map<string, any[]>();
    if (rawRegistrations.length > 0) {
      const ids = rawRegistrations.map((r) => r.id);
      const placeholders = ids.map(() => '?').join(',');
      const pagePrefs = db
        .prepare(
          `SELECT sp.registration_id, sp.session_id, ps.title as session_title, ps.time_label, ps.day_date, ps.track_name
           FROM SessionPreferences sp
           LEFT JOIN ProgramSessions ps ON ps.id = sp.session_id
           WHERE sp.registration_id IN (${placeholders})`
        )
        .all(...ids) as Record<string, any>[];
      for (const p of pagePrefs) {
        if (!prefByReg.has(p.registration_id)) prefByReg.set(p.registration_id, []);
        prefByReg.get(p.registration_id)!.push(p);
      }

      const pageAtt = db
        .prepare(
          `SELECT * FROM AttendanceRecords WHERE registration_id IN (${placeholders}) ORDER BY check_in_time DESC`
        )
        .all(...ids) as Record<string, any>[];
      for (const a of pageAtt) {
        if (!attByReg.has(a.registration_id)) attByReg.set(a.registration_id, []);
        attByReg.get(a.registration_id)!.push(a);
      }
    }

    const registrations = rawRegistrations.map((r) => {
      let marketingPrefs = { email: true, whatsapp: true, sms: false, partner_updates: true };
      try {
        if (r.marketing_preferences_json) {
          marketingPrefs = { ...marketingPrefs, ...JSON.parse(r.marketing_preferences_json) };
        }
      } catch {
        // default
      }
      return {
        ...r,
        profile_image_data: '',
        marketing_preferences: marketingPrefs,
        selected_sessions: prefByReg.get(r.id) || [],
        attendance: attByReg.get(r.id) || [],
      };
    });

    const emails = db
      .prepare(
        'SELECT id, registration_id, recipient_email, template_type, subject, delivery_status, sent_at FROM EmailNotifications ORDER BY sent_at DESC LIMIT 100'
      )
      .all();

    res.json({
      registrations,
      total,
      page: safePage,
      limit,
      totalPages,
      emails,
    });
  }
);

app.get(
  '/api/admin/registrations/:id',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    const r = db.prepare('SELECT * FROM Registrations WHERE id = ?').get(id) as
      | Record<string, any>
      | undefined;
    if (!r) {
      res.status(404).json({ error: 'Registration not found.' });
      return;
    }
    let marketingPrefs = { email: true, whatsapp: true, sms: false, partner_updates: true };
    try {
      if (r.marketing_preferences_json) {
        marketingPrefs = { ...marketingPrefs, ...JSON.parse(r.marketing_preferences_json) };
      }
    } catch {
      // default
    }
    const selectedSessions = db
      .prepare(
        `SELECT sp.registration_id, sp.session_id, ps.title as session_title, ps.time_label, ps.day_date, ps.track_name
         FROM SessionPreferences sp
         LEFT JOIN ProgramSessions ps ON ps.id = sp.session_id
         WHERE sp.registration_id = ?`
      )
      .all(r.id);
    const attendance = db
      .prepare('SELECT * FROM AttendanceRecords WHERE registration_id = ? ORDER BY check_in_time DESC')
      .all(r.id);

    res.json({
      registration: {
        ...r,
        marketing_preferences: marketingPrefs,
        selected_sessions: selectedSessions,
        attendance,
      },
    });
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
      email,
      phone,
      company,
      gstin,
      wants_gst_invoice,
      billing_address,
      is_mig_member,
      interested_mig_national_membership,
      interested_business_expo,
      referral_code,
      mig_member_number,
      designation,
      industry,
      city,
      state,
      stay_option,
      pickup_drop_option,
      consent_public_profile,
      consent_public_photo,
      registration_status,
      payment_status,
    } = req.body || {};

    db.prepare(`
      UPDATE Registrations
      SET full_name = COALESCE(@full_name, full_name),
          email = COALESCE(@email, email),
          phone = COALESCE(@phone, phone),
          company = COALESCE(@company, company),
          gstin = COALESCE(@gstin, gstin),
          wants_gst_invoice = COALESCE(@wants_gst_invoice, wants_gst_invoice),
          billing_address = COALESCE(@billing_address, billing_address),
          mig_member_number = COALESCE(@mig_member_number, mig_member_number),
          designation = COALESCE(@designation, designation),
          industry = COALESCE(@industry, industry),
          city = COALESCE(@city, city),
          state = COALESCE(@state, state),
          stay_option = COALESCE(@stay_option, stay_option),
          pickup_drop_option = COALESCE(@pickup_drop_option, pickup_drop_option),
          consent_public_profile = COALESCE(@consent_public_profile, consent_public_profile),
          consent_public_photo = COALESCE(@consent_public_photo, consent_public_photo),
          registration_status = COALESCE(@registration_status, registration_status),
          payment_status = COALESCE(@payment_status, payment_status)
      WHERE id = @id
    `).run({
      id: regId,
      full_name: full_name !== undefined ? String(full_name).trim() : null,
      email: email !== undefined ? String(email).trim().toLowerCase() : null,
      phone: phone !== undefined ? String(phone).trim() : null,
      company: company !== undefined ? String(company).trim() : null,
      gstin: gstin !== undefined ? String(gstin).trim().toUpperCase() : null,
      wants_gst_invoice:
        wants_gst_invoice !== undefined ? (wants_gst_invoice ? 1 : 0) : null,
      billing_address: billing_address !== undefined ? String(billing_address).trim() : null,
      mig_member_number: mig_member_number !== undefined ? String(mig_member_number).trim() : null,
      designation: designation !== undefined ? String(designation).trim() : null,
      industry: industry !== undefined ? String(industry).trim() : null,
      city: city !== undefined ? String(city).trim() : null,
      state: state !== undefined ? String(state).trim() : null,
      stay_option: stay_option !== undefined ? String(stay_option).trim() : null,
      pickup_drop_option: pickup_drop_option !== undefined ? String(pickup_drop_option).trim() : null,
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

app.delete(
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

    const deleteTx = db.transaction(() => {
      db.prepare('DELETE FROM SessionPreferences WHERE registration_id = ?').run(regId);
      db.prepare('DELETE FROM AttendanceRecords WHERE registration_id = ?').run(regId);
      db.prepare('DELETE FROM GeneratedBadges WHERE registration_id = ?').run(regId);
      db.prepare('DELETE FROM EmailNotifications WHERE registration_id = ?').run(regId);
      db.prepare('DELETE FROM PaymentTransactions WHERE registration_id = ?').run(regId);
      db.prepare('DELETE FROM Registrations WHERE id = ?').run(regId);
    });
    deleteTx();

    recordAuditLog(session, 'DELETE_REGISTRATION', `Registrations/${regId}`, {
      full_name: existing.full_name,
      email: existing.email,
      registration_number: existing.registration_number,
    });

    res.json({ ok: true });
  }
);

app.post(
  '/api/admin/registrations/:id/resend-email',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  async (req: Request, res: Response) => {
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
      let resendPdf = '';
      try {
        resendPdf = await buildPassPdfBase64(reg);
      } catch (err) {
        console.error('Pass PDF generation failed:', err);
      }
      sendTransactionalEmail({
        registrationId: reg.id,
        recipientEmail: reg.email,
        templateType: 'REGISTRATION_CONFIRMATION',
        subject: `[Resent] Confirmed [${reg.registration_number}] — MIG BIZCON 2027 Pass & Badges`,
        heading: 'Your MIG BIZCON 2027 Confirmed Pass & #IRegistered Badges',
        bodyLines: [
          `Dear ${reg.full_name},`,
          `Here is your confirmed registration pass for <strong>MIG BIZCON 2027</strong> (${reg.registration_number}).`,
          `Category: ${reg.category_name_snapshot} · Dates: 08–09 January 2027 · FLAME University, Pune.`,
        ],
        ctaLabel: 'ACCESS QR TICKET & #IREGISTERED BADGES',
        ctaUrl: ticketUrl,
        pdfAttachment: resendPdf
          ? { filename: `MIG_BIZCON_2027_${reg.registration_number || 'Pass'}_Pass.pdf`, base64: resendPdf }
          : undefined,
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

// Super Admin Manual Payment Confirmation (bypasses CCAvenue when gateway glitches)
app.post(
  '/api/admin/registrations/:id/manual-confirm',
  requireRole(['SUPER_ADMIN']),
  async (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const regId = String(req.params.id || '').trim();
    const reason = String(req.body?.reason || '').trim();

    if (reason.length < 20) {
      res.status(400).json({
        error: 'Please provide a reason of at least 20 characters for manual confirmation.',
      });
      return;
    }

    const reg = db
      .prepare('SELECT * FROM Registrations WHERE id = ?')
      .get(regId) as Record<string, any> | undefined;

    if (!reg) {
      res.status(404).json({ error: 'Registration not found.' });
      return;
    }

    if (reg.registration_status === 'CONFIRMED' && reg.payment_status === 'PAID') {
      res.status(409).json({ error: 'This registration is already confirmed and paid.' });
      return;
    }

    const now = new Date().toISOString();
    let registrationNumber = String(reg.registration_number || '').trim();
    const manualTxId = `MANUAL_${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    const eventId = `manual_confirm_${regId}_${Date.now()}`;

    const confirmTx = db.transaction(() => {
      if (!registrationNumber) {
        const confirmedCount = (
          db.prepare('SELECT COUNT(*) as c FROM Registrations WHERE registration_number IS NOT NULL').get() as {
            c: number;
          }
        ).c;
        registrationNumber = `MIG27-${1001 + confirmedCount}`;
      }

      // Confirm registration identically to CCAvenue (no public marker distinguishing manual vs CCAvenue)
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
        reg_id: regId,
      });

      const existingTx = db
        .prepare('SELECT id FROM PaymentTransactions WHERE registration_id = ? ORDER BY created_at DESC LIMIT 1')
        .get(regId) as { id: string } | undefined;

      const metaJson = JSON.stringify({
        manual_admin_confirm: true,
        reason,
        confirmed_by_id: session.userId,
        confirmed_by_email: session.email,
        confirmed_at: now,
      });

      if (existingTx) {
        db.prepare(`
          UPDATE PaymentTransactions
          SET status = 'PAID',
              gateway = 'MANUAL_ADMIN',
              mode = 'MANUAL',
              transaction_id = @transaction_id,
              gateway_response_json = @gateway_response_json,
              updated_at = @now
          WHERE id = @tx_id
        `).run({
          transaction_id: manualTxId,
          gateway_response_json: metaJson,
          now,
          tx_id: existingTx.id,
        });
      } else {
        const amountInr = Math.round(Number(reg.locked_fee_inr || 0));
        db.prepare(`
          INSERT INTO PaymentTransactions (
            id, registration_id, gateway, mode, reference_id, transaction_id,
            amount_paise, amount_inr, currency, status, gateway_response_json, created_at, updated_at
          ) VALUES (
            @id, @registration_id, 'MANUAL_ADMIN', 'MANUAL', @reference_id, @transaction_id,
            @amount_paise, @amount_inr, 'INR', 'PAID', @gateway_response_json, @now, @now
          )
        `).run({
          id: `tx_${crypto.randomUUID()}`,
          registration_id: regId,
          reference_id: manualTxId,
          transaction_id: manualTxId,
          amount_paise: amountInr * 100,
          amount_inr: amountInr,
          gateway_response_json: metaJson,
          now,
        });
      }

      // Record in WebhookEvents log for complete admin visibility
      db.prepare(`
        INSERT INTO WebhookEvents (
          id, gateway_event_id, event_type, signature_valid, processing_status, received_at, processing_result, payload_summary_json
        ) VALUES (
          @id, @gateway_event_id, 'admin.manual_confirm', 1, 'PROCESSED', @now, @result, @payload_summary_json
        )
      `).run({
        id: `wh_${crypto.randomUUID()}`,
        gateway_event_id: eventId,
        now,
        result: `MANUAL ADMIN CONFIRM by ${session.email}: Registration ${registrationNumber} (${reg.full_name}) confirmed without CCAvenue. Reason: ${reason}`,
        payload_summary_json: JSON.stringify({
          registrationId: regId,
          registrationNumber,
          manualTxId,
          confirmedBy: session.email,
          reason,
          amountInr: reg.locked_fee_inr,
        }),
      });
    });

    confirmTx();

    // Record in AuditLogs
    recordAuditLog(session, 'MANUAL_CONFIRM_PAYMENT', `Registrations/${regId}`, {
      source: 'MANUAL_ADMIN_WITHOUT_CCAVENUE',
      registration_number: registrationNumber,
      full_name: reg.full_name,
      email: reg.email,
      amount_inr: reg.locked_fee_inr,
      manual_tx_id: manualTxId,
      previous_registration_status: reg.registration_status,
      previous_payment_status: reg.payment_status,
      reason,
    });

    // Follow the exact same post-confirmation email & WhatsApp workflow (indistinguishable to delegate)
    const updatedReg = db.prepare('SELECT * FROM Registrations WHERE id = ?').get(regId) as Record<string, any>;
    const settings = getParsedEventSettings();
    const appUrl = resolvePublicOrigin(req);
    const ticketUrl = `${appUrl}/?ticket=${updatedReg.opaque_qr_token}`;

    let passPdfBase64 = '';
    try {
      passPdfBase64 = await buildPassPdfBase64(updatedReg);
    } catch (err) {
      console.error('Pass PDF generation failed on manual confirm:', err);
    }

    const renderedConfirmation = renderConfirmationEmailFromTemplate({
      full_name: String(updatedReg.full_name || ''),
      registration_number: String(registrationNumber),
      category_name: String(updatedReg.category_name_snapshot || 'Delegate'),
      company: String(updatedReg.company || ''),
      designation: String(updatedReg.designation || ''),
      dates_display: settings.dates_display || '08–09 JAN 2027',
      venue_name: settings.venue_name || 'FLAME University, Pune',
      ticket_url: ticketUrl,
      organiser_name: settings.organiser_name || 'Mahesh Industrial Group (MIG)',
      contact_email: settings.contact?.email || 'register@migindia.org',
    });

    sendTransactionalEmail({
      registrationId: updatedReg.id,
      recipientEmail: updatedReg.email,
      templateType: 'PAYMENT_CONFIRMATION',
      subject: `Payment Verified: ₹${Number(updatedReg.locked_fee_inr || 0).toLocaleString('en-IN')} for MIG BIZCON 2027`,
      heading: 'Payment Successfully Verified',
      bodyLines: [
        `Dear ${updatedReg.full_name},`,
        `We have verified your payment of <strong>₹${Number(updatedReg.locked_fee_inr || 0).toLocaleString('en-IN')}</strong>.`,
        `Category: <strong>${updatedReg.category_name_snapshot}</strong>`,
      ],
      ctaLabel: 'VIEW TICKET & GST INVOICE',
      ctaUrl: ticketUrl,
    });

    sendTransactionalEmail({
      registrationId: updatedReg.id,
      recipientEmail: updatedReg.email,
      templateType: 'REGISTRATION_CONFIRMATION',
      subject: renderedConfirmation.subject,
      heading: `You're Confirmed for MIG BIZCON 2027!`,
      bodyLines: [],
      customHtml: renderedConfirmation.html,
      pdfAttachment: passPdfBase64
        ? {
          filename: `MIG_BIZCON_2027_${registrationNumber}_Pass.pdf`,
          base64: passPdfBase64,
        }
        : undefined,
    });

    if (passPdfBase64) {
      db.prepare('UPDATE Registrations SET pass_email_sent = 1 WHERE id = ?').run(updatedReg.id);
    }

    void sendInteraktWhatsAppNotification({
      phone: String(updatedReg.phone || ''),
      fullName: String(updatedReg.full_name || ''),
      registrationNumber: String(registrationNumber),
      categoryName: String(updatedReg.category_name_snapshot || 'Delegate'),
      ticketUrl,
    });

    res.json({
      ok: true,
      registrationNumber,
      opaqueQrToken: updatedReg.opaque_qr_token,
      message: `Registration ${registrationNumber} manually confirmed & pass dispatched.`,
    });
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

// ----------------------------------------------------------------------------
// GOOGLE SHEET SYNC (read-only, token protected; pulled by Apps Script)
// ----------------------------------------------------------------------------
app.get('/api/integrations/sheet/members', (req: Request, res: Response) => {
  const expected = (process.env.SHEET_SYNC_TOKEN || '').trim();
  if (!expected) {
    res.status(503).json({ error: 'Sheet sync is not configured.' });
    return;
  }
  const provided = String(req.header('x-sync-token') || req.query.token || '').trim();
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    res.status(401).json({ error: 'Unauthorized.' });
    return;
  }

  const appUrl = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  const members = db
    .prepare('SELECT * FROM MigMembers ORDER BY CAST(sr_no AS INTEGER) ASC, created_at ASC')
    .all() as Record<string, any>[];

  const activeFilter = `registration_status != 'CANCELLED' AND payment_status NOT IN ('FAILED', 'REFUNDED')`;
  const asMember = db.prepare(
    `SELECT COUNT(*) AS c FROM Registrations
     WHERE is_mig_member = 1 AND LOWER(TRIM(mig_member_number)) = LOWER(?) AND ${activeFilter}`
  );
  const asReferral = db.prepare(
    `SELECT COUNT(*) AS c FROM Registrations
     WHERE LOWER(TRIM(referral_code)) = LOWER(?) AND ${activeFilter}`
  );
  const last10 = (v: unknown) => String(v || '').replace(/\D/g, '').slice(-10);
  const regs = db
    .prepare(
      `SELECT registration_number, opaque_qr_token, registration_status, payment_status,
              is_mig_member, mig_member_number, phone
       FROM Registrations
       WHERE registration_status != 'CANCELLED'
       ORDER BY (registration_status = 'CONFIRMED') DESC, created_at DESC`
    )
    .all() as Record<string, any>[];
  const passByNo = new Map<string, Record<string, any>>();
  const passByPhone = new Map<string, Record<string, any>>();
  for (const r of regs) {
    if (r.is_mig_member === 1) {
      const k = String(r.mig_member_number || '').trim().toLowerCase();
      if (k && !passByNo.has(k)) passByNo.set(k, r);
    }
    const ph = last10(r.phone);
    if (ph.length === 10 && !passByPhone.has(ph)) passByPhone.set(ph, r);
  }
  const ownPass = {
    get: (no: string, mobile: string) =>
      passByNo.get(no.toLowerCase()) || passByPhone.get(last10(mobile)),
  };

  const rows = members.map((m) => {
    const no = String(m.membership_no || '').trim();
    const memberUses = (asMember.get(no) as { c: number }).c;
    const referralUses = (asReferral.get(no) as { c: number }).c;
    const pass = ownPass.get(no, String(m.mobile_number || ''));
    return {
      sr_no: m.sr_no,
      membership_no: no,
      first_name: m.first_name,
      last_name: m.last_name,
      country_code: '91',
      mobile_number: m.mobile_number,
      redemptions: `${memberUses + referralUses} / 4`,
      used_as_member: memberUses,
      used_as_referral: referralUses,
      registration_no: pass ? pass.registration_number : '',
      pass_status: !pass
        ? 'NOT REGISTERED'
        : pass.registration_status === 'CONFIRMED'
          ? 'CONFIRMED'
          : pass.registration_status === 'PENDING_PAYMENT'
            ? 'PAYMENT PENDING'
            : String(pass.registration_status),
      pass_link:
        pass && pass.registration_status === 'CONFIRMED' && pass.payment_status === 'PAID'
          ? `${appUrl}/api/tickets/${pass.opaque_qr_token}/pass.png`
          : '',
    };
  });

  const allRegs = db
    .prepare(
      `SELECT registration_number, opaque_qr_token, full_name, email, phone, company, designation,
              city, state, category_name_snapshot, is_mig_member, mig_member_number, referral_code,
              locked_fee_inr, registration_status, payment_status, created_at, confirmed_at
       FROM Registrations
       WHERE registration_status = 'CONFIRMED' AND payment_status = 'PAID'
       ORDER BY created_at DESC`
    )
    .all() as Record<string, any>[];
  const registrations = allRegs.map((r) => ({
    registration_no: r.registration_number || '',
    country_code: '91',
    full_name: r.full_name,
    email: r.email,
    phone: r.phone,
    company: r.company,
    designation: r.designation,
    city: r.city,
    state: r.state,
    category: r.category_name_snapshot,
    mig_member_no: r.is_mig_member === 1 ? r.mig_member_number : '',
    referral_code: r.referral_code || '',
    amount_inr: r.locked_fee_inr,
    payment_status:
      r.registration_status === 'CONFIRMED'
        ? 'CONFIRMED'
        : r.registration_status === 'PENDING_PAYMENT'
          ? 'PAYMENT PENDING'
          : String(r.registration_status),
    registered_at: r.created_at,
    confirmed_at: r.confirmed_at || '',
    pass_link:
      r.registration_status === 'CONFIRMED' && r.payment_status === 'PAID'
        ? `${appUrl}/api/tickets/${r.opaque_qr_token}/pass.png`
        : '',
  }));

  res.json({
    generated_at: new Date().toISOString(),
    count: rows.length,
    members: rows,
    registrations_count: registrations.length,
    registrations,
  });
});

// ----------------------------------------------------------------------------
// ADMIN: MIG MEMBERS DIRECTORY & REFERRALS TRACKING
// ----------------------------------------------------------------------------
app.get(
  '/api/admin/mig-members',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (_req: Request, res: Response) => {
    const members = db.prepare('SELECT * FROM MigMembers ORDER BY CAST(sr_no AS INTEGER) ASC, created_at DESC').all() as Record<string, any>[];
    const memberCounts = db
      .prepare(
        `SELECT LOWER(TRIM(mig_member_number)) as code, COUNT(*) as cnt
         FROM Registrations
         WHERE is_mig_member = 1 AND registration_status != 'CANCELLED' AND payment_status NOT IN ('FAILED', 'REFUNDED')
         GROUP BY LOWER(TRIM(mig_member_number))`
      )
      .all() as { code: string; cnt: number }[];
    const refCounts = db
      .prepare(
        `SELECT LOWER(TRIM(referral_code)) as code, COUNT(*) as cnt
         FROM Registrations
         WHERE referral_code != '' AND registration_status != 'CANCELLED' AND payment_status NOT IN ('FAILED', 'REFUNDED')
         GROUP BY LOWER(TRIM(referral_code))`
      )
      .all() as { code: string; cnt: number }[];

    const memMap = new Map(memberCounts.map((r) => [r.code, r.cnt]));
    const refMap = new Map(refCounts.map((r) => [r.code, r.cnt]));

    const enriched = members.map((m) => {
      const key = String(m.membership_no || '').trim().toLowerCase();
      const used_as_member = memMap.get(key) || 0;
      const used_as_referral = refMap.get(key) || 0;
      return {
        ...m,
        used_as_member,
        used_as_referral,
        total_uses: used_as_member + used_as_referral,
      };
    });

    res.json({ members: enriched });
  }
);

app.post(
  '/api/admin/mig-members',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const { sr_no, membership_no, first_name, last_name, mobile_number } = req.body || {};
    const cleanNo = String(membership_no || '').trim();
    if (!cleanNo) {
      res.status(400).json({ error: 'Membership No. is required.' });
      return;
    }
    const existing = db.prepare('SELECT id FROM MigMembers WHERE LOWER(TRIM(membership_no)) = LOWER(?)').get(cleanNo);
    if (existing) {
      res.status(409).json({ error: `Membership No. "${cleanNo}" already exists.` });
      return;
    }
    const id = `mig_${crypto.randomUUID()}`;
    db.prepare(`
      INSERT INTO MigMembers (id, sr_no, membership_no, first_name, last_name, mobile_number, created_at)
      VALUES (@id, @sr_no, @membership_no, @first_name, @last_name, @mobile_number, @created_at)
    `).run({
      id,
      sr_no: String(sr_no || '').trim(),
      membership_no: cleanNo,
      first_name: String(first_name || '').trim(),
      last_name: String(last_name || '').trim(),
      mobile_number: String(mobile_number || '').trim(),
      created_at: new Date().toISOString(),
    });
    backupMigMembersToDisk();
    recordAuditLog(session, 'CREATE_MIG_MEMBER', `MigMembers/${cleanNo}`, { first_name, last_name });
    res.status(201).json({ ok: true, id });
  }
);

app.post(
  '/api/admin/mig-members/import',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const { rows } = req.body || {};
    if (!Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({ error: 'No member rows provided for import.' });
      return;
    }
    const upsertMember = db.prepare(`
      INSERT INTO MigMembers (id, sr_no, membership_no, first_name, last_name, mobile_number, created_at)
      VALUES (@id, @sr_no, @membership_no, @first_name, @last_name, @mobile_number, @created_at)
      ON CONFLICT(membership_no) DO UPDATE SET
        sr_no = excluded.sr_no,
        first_name = excluded.first_name,
        last_name = excluded.last_name,
        mobile_number = excluded.mobile_number
    `);
    let imported = 0;
    const now = new Date().toISOString();
    const tx = db.transaction(() => {
      for (const row of rows) {
        const cleanNo = String(row.membership_no || '').trim();
        if (!cleanNo) continue;
        upsertMember.run({
          id: `mig_${crypto.randomUUID()}`,
          sr_no: String(row.sr_no || '').trim(),
          membership_no: cleanNo,
          first_name: String(row.first_name || '').trim(),
          last_name: String(row.last_name || '').trim(),
          mobile_number: String(row.mobile_number || '').trim(),
          created_at: now,
        });
        imported++;
      }
    });
    tx();
    backupMigMembersToDisk();
    recordAuditLog(session, 'IMPORT_MIG_MEMBERS', 'MigMembers', { imported });
    res.json({ ok: true, imported });
  }
);

app.patch(
  '/api/admin/mig-members/:id',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const id = String(req.params.id);
    const { sr_no, membership_no, first_name, last_name, mobile_number } = req.body || {};
    db.prepare(`
      UPDATE MigMembers
      SET sr_no = COALESCE(@sr_no, sr_no),
          membership_no = COALESCE(@membership_no, membership_no),
          first_name = COALESCE(@first_name, first_name),
          last_name = COALESCE(@last_name, last_name),
          mobile_number = COALESCE(@mobile_number, mobile_number)
      WHERE id = @id
    `).run({
      id,
      sr_no: sr_no !== undefined ? String(sr_no).trim() : null,
      membership_no: membership_no !== undefined ? String(membership_no).trim() : null,
      first_name: first_name !== undefined ? String(first_name).trim() : null,
      last_name: last_name !== undefined ? String(last_name).trim() : null,
      mobile_number: mobile_number !== undefined ? String(mobile_number).trim() : null,
    });
    backupMigMembersToDisk();
    recordAuditLog(session, 'UPDATE_MIG_MEMBER', `MigMembers/${id}`, req.body || {});
    res.json({ ok: true });
  }
);

app.delete(
  '/api/admin/mig-members/:id',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const id = String(req.params.id);
    db.prepare('DELETE FROM MigMembers WHERE id = ?').run(id);
    backupMigMembersToDisk();
    recordAuditLog(session, 'DELETE_MIG_MEMBER', `MigMembers/${id}`, {});
    res.json({ ok: true });
  }
);

app.get(
  '/api/admin/referrals',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (_req: Request, res: Response) => {
    const rows = db
      .prepare(
        `SELECT id, first_name, middle_name, last_name, full_name, city, state, created_at,
                is_mig_member, mig_member_number, referral_code, referral_member_name,
                registration_status, payment_status
         FROM Registrations
         WHERE referral_code != '' OR (is_mig_member = 1 AND mig_member_number != '')
         ORDER BY created_at DESC`
      )
      .all() as Record<string, any>[];

    const migMembers = db
      .prepare('SELECT membership_no, first_name, last_name FROM MigMembers')
      .all() as { membership_no: string; first_name: string; last_name: string }[];
    const memberNameMap = new Map(
      migMembers.map((m) => [
        String(m.membership_no || '').trim().toLowerCase(),
        [m.first_name, m.last_name].filter(Boolean).join(' ').trim(),
      ])
    );

    const memberCounts = db
      .prepare(
        `SELECT LOWER(TRIM(mig_member_number)) as code, COUNT(*) as cnt
         FROM Registrations
         WHERE is_mig_member = 1 AND mig_member_number != '' AND registration_status != 'CANCELLED' AND payment_status NOT IN ('FAILED', 'REFUNDED')
         GROUP BY LOWER(TRIM(mig_member_number))`
      )
      .all() as { code: string; cnt: number }[];

    const refCounts = db
      .prepare(
        `SELECT LOWER(TRIM(referral_code)) as code, COUNT(*) as cnt
         FROM Registrations
         WHERE referral_code != '' AND registration_status != 'CANCELLED' AND payment_status NOT IN ('FAILED', 'REFUNDED')
         GROUP BY LOWER(TRIM(referral_code))`
      )
      .all() as { code: string; cnt: number }[];

    const countMap = new Map<string, number>();
    for (const c of memberCounts) {
      countMap.set(c.code, (countMap.get(c.code) || 0) + c.cnt);
    }
    for (const c of refCounts) {
      countMap.set(c.code, (countMap.get(c.code) || 0) + c.cnt);
    }

    const orgCodes = db
      .prepare('SELECT code, name, max_redemptions FROM ReferralCodes')
      .all() as { code: string; name: string; max_redemptions: number }[];
    const orgCodeMap = new Map(
      orgCodes.map((o) => [String(o.code || '').trim().toLowerCase(), o])
    );

    const referrals = rows.map((r) => {
      const usedCode = String(r.referral_code || r.mig_member_number || '').trim();
      const key = usedCode.toLowerCase();
      const orgInfo = orgCodeMap.get(key);
      const resolvedMemberName =
        String(r.referral_member_name || '').trim() || memberNameMap.get(key) || orgInfo?.name || '';
      return {
        ...r,
        referral_code: usedCode,
        referral_member_name: resolvedMemberName,
        usage_type: orgInfo ? 'Organisation Referral' : r.referral_code ? 'Referral Code' : 'MIG Member',
        no_of_referrals: countMap.get(key) || 0,
        max_redemptions: orgInfo ? orgInfo.max_redemptions : 4,
      };
    });

    res.json({ referrals });
  }
);

app.get(
  '/api/admin/referral-codes',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (_req: Request, res: Response) => {
    const codes = db
      .prepare('SELECT * FROM ReferralCodes ORDER BY created_at DESC')
      .all() as Record<string, any>[];
    const refCounts = db
      .prepare(
        `SELECT LOWER(TRIM(referral_code)) as code, COUNT(*) as cnt
         FROM Registrations
         WHERE referral_code != '' AND registration_status != 'CANCELLED' AND payment_status NOT IN ('FAILED', 'REFUNDED')
         GROUP BY LOWER(TRIM(referral_code))`
      )
      .all() as { code: string; cnt: number }[];
    const countMap = new Map(refCounts.map((c) => [c.code, c.cnt]));

    const enriched = codes.map((c) => ({
      ...c,
      used_count: countMap.get(String(c.code || '').trim().toLowerCase()) || 0,
    }));

    res.json({ referralCodes: enriched });
  }
);

app.post(
  '/api/admin/referral-codes',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const { name, code, max_redemptions, discount_percent, discount_amount_inr } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanCode = String(code || '').trim().toUpperCase();
    const maxRedemptions = Math.floor(Number(max_redemptions || 0));
    const discPct = Number(discount_percent || 0);
    const discAmt = Math.floor(Number(discount_amount_inr || 0));

    if (!cleanName || !cleanCode) {
      res.status(400).json({ error: 'Organisation/Partner Name and Referral Code are required.' });
      return;
    }
    if (!Number.isFinite(maxRedemptions) || maxRedemptions < 1) {
      res.status(400).json({ error: 'Max. Redemptions must be at least 1.' });
      return;
    }
    const hasPct = discPct > 0;
    const hasAmt = discAmt > 0;
    if ((hasPct && hasAmt) || (!hasPct && !hasAmt)) {
      res.status(400).json({
        error: 'Please enter either Discount % OR Discount Amount (₹), not both.',
      });
      return;
    }
    if (hasPct && (discPct <= 0 || discPct > 100)) {
      res.status(400).json({ error: 'Discount % must be between 1 and 100.' });
      return;
    }
    if (hasAmt && (discAmt <= 0 || discAmt > 6000)) {
      res.status(400).json({ error: 'Discount Amount must be between ₹1 and ₹6,000.' });
      return;
    }

    const existingOrg = db
      .prepare('SELECT id FROM ReferralCodes WHERE LOWER(TRIM(code)) = LOWER(?)')
      .get(cleanCode);
    const existingMember = db
      .prepare('SELECT id FROM MigMembers WHERE LOWER(TRIM(membership_no)) = LOWER(?)')
      .get(cleanCode);
    if (existingOrg || existingMember) {
      res.status(409).json({ error: `Code "${cleanCode}" already exists.` });
      return;
    }

    const id = `refc_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO ReferralCodes (
        id, name, code, max_redemptions, discount_percent, discount_amount_inr, created_at
      ) VALUES (
        @id, @name, @code, @max_redemptions, @discount_percent, @discount_amount_inr, @created_at
      )
    `).run({
      id,
      name: cleanName,
      code: cleanCode,
      max_redemptions: maxRedemptions,
      discount_percent: hasPct ? discPct : 0,
      discount_amount_inr: hasAmt ? discAmt : 0,
      created_at: now,
    });

    const created = db.prepare('SELECT * FROM ReferralCodes WHERE id = ?').get(id) as Record<string, any>;
    res.status(201).json({ referralCode: { ...created, used_count: 0 } });
  }
);

app.delete(
  '/api/admin/referral-codes/:id',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    db.prepare('DELETE FROM ReferralCodes WHERE id = ?').run(id);
    res.json({ ok: true });
  }
);

// ----------------------------------------------------------------------------
// GROUP BOOKING SYSTEM (ADMIN, PUBLIC CHECKOUT, PORTAL, DELEGATE STAY ADD-ON)
// ----------------------------------------------------------------------------
app.get(
  '/api/admin/group-bookings',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const appUrl = resolvePublicOrigin(req);
    const groups = db
      .prepare('SELECT * FROM GroupBookings ORDER BY created_at DESC')
      .all() as Record<string, any>[];
    const regCounts = db
      .prepare(
        `SELECT group_booking_id, COUNT(*) as cnt
         FROM Registrations
         WHERE group_booking_id != '' AND registration_status != 'CANCELLED'
         GROUP BY group_booking_id`
      )
      .all() as { group_booking_id: string; cnt: number }[];
    const countMap = new Map(regCounts.map((r) => [r.group_booking_id, r.cnt]));

    const enriched = groups.map((g) => ({
      ...g,
      registered_count: countMap.get(g.id) || 0,
      share_url: `${appUrl}/?group=${encodeURIComponent(g.link_token)}`,
    }));

    res.json({ groupBookings: enriched });
  }
);

app.post(
  '/api/admin/group-bookings',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const { group_name, booker_name, booker_phone, booker_email } = req.body || {};
    const cleanGroup = String(group_name || '').trim();
    const cleanName = String(booker_name || '').trim();
    const cleanPhone = normalize10DigitPhone(booker_phone);
    const cleanEmail = sanitizeEmailInput(booker_email);

    if (!cleanGroup || !cleanName || cleanPhone.length !== 10 || !isRelaxedEmail(cleanEmail)) {
      res.status(400).json({
        error: 'Please enter Group Booking Name, Booker Name, Phone Number, and a valid Email.',
      });
      return;
    }

    const id = `grp_${crypto.randomUUID()}`;
    const linkToken = crypto.randomBytes(12).toString('hex');
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO GroupBookings (
        id, link_token, group_name, booker_name, booker_phone, booker_email, created_at
      ) VALUES (
        @id, @link_token, @group_name, @booker_name, @booker_phone, @booker_email, @created_at
      )
    `).run({
      id,
      link_token: linkToken,
      group_name: cleanGroup,
      booker_name: cleanName,
      booker_phone: cleanPhone,
      booker_email: cleanEmail,
      created_at: now,
    });

    const appUrl = resolvePublicOrigin(req);
    const created = db.prepare('SELECT * FROM GroupBookings WHERE id = ?').get(id) as Record<string, any>;
    res.status(201).json({
      groupBooking: {
        ...created,
        registered_count: 0,
        share_url: `${appUrl}/?group=${encodeURIComponent(linkToken)}`,
      },
    });
  }
);

app.delete(
  '/api/admin/group-bookings/:id',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    const regCount = (
      db
        .prepare("SELECT COUNT(*) as c FROM Registrations WHERE group_booking_id = ? AND registration_status != 'CANCELLED'")
        .get(id) as { c: number }
    ).c;
    if (regCount > 0) {
      res.status(409).json({
        error: `Cannot delete this group booking because ${regCount} delegate(s) are already registered under it.`,
      });
      return;
    }
    db.prepare('DELETE FROM GroupBookings WHERE id = ?').run(id);
    res.json({ ok: true });
  }
);

app.get('/api/public/group-bookings/:linkToken', (req: Request, res: Response) => {
  const linkToken = String(req.params.linkToken || '').trim();
  const grp = db
    .prepare('SELECT * FROM GroupBookings WHERE link_token = ?')
    .get(linkToken) as Record<string, any> | undefined;

  if (!grp) {
    res.status(404).json({ error: 'Group booking link is invalid or no longer active.' });
    return;
  }

  const registeredCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM Registrations WHERE group_booking_id = ? AND registration_status != 'CANCELLED'")
      .get(grp.id) as { c: number }
  ).c;

  res.json({
    id: grp.id,
    link_token: grp.link_token,
    group_name: grp.group_name,
    booker_name: grp.booker_name,
    member_count: grp.member_count,
    base_per_member_inr: grp.base_per_member_inr,
    discount_percent: grp.discount_percent,
    slashed_per_member_inr: grp.slashed_per_member_inr,
    subtotal_inr: grp.subtotal_inr,
    gst_amount_inr: grp.gst_amount_inr,
    total_payable_inr: grp.total_payable_inr,
    payment_status: grp.payment_status,
    registered_count: registeredCount,
    portal_username: grp.payment_status === 'PAID' ? grp.portal_username : undefined,
    portal_password: grp.payment_status === 'PAID' ? grp.portal_password : undefined,
  });
});

app.post('/api/public/group-bookings/:linkToken/checkout', (req: Request, res: Response) => {
  const linkToken = String(req.params.linkToken || '').trim();
  const grp = db
    .prepare('SELECT * FROM GroupBookings WHERE link_token = ?')
    .get(linkToken) as Record<string, any> | undefined;

  if (!grp) {
    res.status(404).json({ error: 'Group booking link not found.' });
    return;
  }
  if (grp.payment_status === 'PAID') {
    res.status(409).json({ error: 'This group booking has already been paid.' });
    return;
  }

  const count = Math.floor(Number(req.body?.memberCount || 0));
  if (!Number.isFinite(count) || count < 2 || count > 500) {
    res.status(400).json({ error: 'Please select between 2 and 500 members for a group booking.' });
    return;
  }

  const pricing = calculateGroupPricing(count);
  const orderId = `GRP-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  db.prepare(`
    UPDATE GroupBookings
    SET member_count = @member_count,
        base_per_member_inr = @base_per_member_inr,
        discount_percent = @discount_percent,
        slashed_per_member_inr = @slashed_per_member_inr,
        subtotal_inr = @subtotal_inr,
        gst_amount_inr = @gst_amount_inr,
        total_payable_inr = @total_payable_inr,
        ccavenue_order_id = @ccavenue_order_id,
        payment_status = 'PENDING'
    WHERE id = @id
  `).run({
    member_count: pricing.memberCount,
    base_per_member_inr: pricing.basePerMember,
    discount_percent: pricing.discountPercent,
    slashed_per_member_inr: pricing.slashedPerMember,
    subtotal_inr: pricing.subtotal,
    gst_amount_inr: pricing.gstAmount,
    total_payable_inr: pricing.totalPayable,
    ccavenue_order_id: orderId,
    id: grp.id,
  });

  const gw = getGatewayCredentials();
  if (!gw.isConfigured) {
    // Allow immediate test confirmation when live CCAvenue credentials are not configured
    const finalized = completeGroupBookingPayment(grp.id, `TEST_${orderId}`, req);
    res.json({
      ok: true,
      testConfirmed: true,
      portal_username: finalized.portal_username,
      portal_password: finalized.portal_password,
      pricing,
    });
    return;
  }

  const updatedGrp = db.prepare('SELECT * FROM GroupBookings WHERE id = ?').get(grp.id) as Record<string, any>;
  const bundle = buildCcavenueCheckoutBundle(
    {
      id: updatedGrp.id,
      opaque_qr_token: updatedGrp.link_token,
      full_name: updatedGrp.booker_name,
      email: updatedGrp.booker_email,
      phone: updatedGrp.booker_phone,
      company: updatedGrp.group_name,
      city: 'Pune',
      state: 'Maharashtra',
      category_name_snapshot: `Group Booking (${updatedGrp.member_count} Members)`,
      locked_fee_inr: updatedGrp.total_payable_inr,
    },
    orderId,
    req
  );

  res.json({
    ok: true,
    pricing,
    ccavenue: bundle,
  });
});

function getGroupMembersList(groupId: string) {
  return db
    .prepare(
      `SELECT id, registration_number, opaque_qr_token, first_name, middle_name, last_name, full_name,
              phone, email, company, designation, stay_option, stay_fee_inr, created_at
       FROM Registrations
       WHERE group_booking_id = ? AND registration_status != 'CANCELLED'
       ORDER BY created_at DESC`
    )
    .all(groupId) as Record<string, any>[];
}

app.post('/api/group-portal/login', (req: Request, res: Response) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '').trim();
  if (!username || !password) {
    res.status(400).json({ error: 'Please enter both your Group Login ID and Password.' });
    return;
  }

  const grp = db
    .prepare(
      "SELECT * FROM GroupBookings WHERE LOWER(portal_username) = LOWER(?) AND portal_password = ? AND payment_status = 'PAID' LIMIT 1"
    )
    .get(username, password) as Record<string, any> | undefined;

  if (!grp) {
    res.status(401).json({ error: 'Invalid Group Login ID or Password, or payment is not yet confirmed.' });
    return;
  }

  const members = getGroupMembersList(grp.id);
  res.json({
    ok: true,
    group: {
      id: grp.id,
      group_name: grp.group_name,
      booker_name: grp.booker_name,
      booker_email: grp.booker_email,
      member_count: grp.member_count,
      slashed_per_member_inr: grp.slashed_per_member_inr,
      discount_percent: grp.discount_percent,
      portal_username: grp.portal_username,
    },
    members,
    remainingSeats: Math.max(0, Number(grp.member_count) - members.length),
  });
});

app.post('/api/group-portal/members', (req: Request, res: Response) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '').trim();
  const inputMembers = Array.isArray(req.body?.members) ? req.body.members : [];

  const grp = db
    .prepare(
      "SELECT * FROM GroupBookings WHERE LOWER(portal_username) = LOWER(?) AND portal_password = ? AND payment_status = 'PAID' LIMIT 1"
    )
    .get(username, password) as Record<string, any> | undefined;

  if (!grp) {
    res.status(401).json({ error: 'Invalid Group Booking session. Please sign in again.' });
    return;
  }

  if (inputMembers.length === 0) {
    res.status(400).json({ error: 'Please provide at least one delegate to register.' });
    return;
  }

  const existingMembers = getGroupMembersList(grp.id);
  const remainingSeats = Math.max(0, Number(grp.member_count) - existingMembers.length);
  if (inputMembers.length > remainingSeats) {
    res.status(400).json({
      error: `Only ${remainingSeats} seat(s) remaining in this group booking (attempted to add ${inputMembers.length}).`,
    });
    return;
  }

  // Validate all rows first
  const seenEmails = new Set<string>();
  const seenPhones = new Set<string>();
  const normalizedRows: {
    first_name: string;
    middle_name: string;
    last_name: string;
    full_name: string;
    phone: string;
    email: string;
    company: string;
    designation: string;
  }[] = [];

  for (let idx = 0; idx < inputMembers.length; idx++) {
    const row = inputMembers[idx] || {};
    const first_name = String(row.first_name || '').trim();
    const middle_name = String(row.middle_name || '').trim();
    const last_name = String(row.last_name || '').trim();
    const phone = normalize10DigitPhone(row.phone);
    const email = sanitizeEmailInput(row.email);
    const company = String(row.company || '').trim();
    const designation = String(row.designation || '').trim();
    const rowLabel = `Row ${idx + 1}`;

    if (!first_name || !last_name || !phone || !email || !company || !designation) {
      res.status(400).json({
        error: `${rowLabel}: First Name, Last Name, Phone, Email, Company, and Designation are all required.`,
      });
      return;
    }
    if (!isRelaxedEmail(email)) {
      res.status(400).json({ error: `${rowLabel}: Invalid email address (${email}).` });
      return;
    }
    const phoneDigits = phone;
    if (phoneDigits.length !== 10) {
      res.status(400).json({ error: `${rowLabel}: Please enter a valid 10-digit mobile number.` });
      return;
    }
    if (seenEmails.has(email)) {
      res.status(400).json({ error: `${rowLabel}: Duplicate email (${email}) in batch.` });
      return;
    }
    if (seenPhones.has(phoneDigits)) {
      res.status(400).json({ error: `${rowLabel}: Duplicate phone number (${phone}) in batch.` });
      return;
    }
    seenEmails.add(email);
    seenPhones.add(phoneDigits);

    const dupEmail = db
      .prepare("SELECT id FROM Registrations WHERE LOWER(email) = ? AND registration_status != 'CANCELLED' LIMIT 1")
      .get(email);
    if (dupEmail) {
      res.status(409).json({ error: `${rowLabel}: Email ${email} is already registered.` });
      return;
    }

    const dupPhone = db
      .prepare(
        "SELECT id FROM Registrations WHERE REPLACE(REPLACE(REPLACE(phone, ' ', ''), '+', ''), '-', '') LIKE ? AND registration_status != 'CANCELLED' LIMIT 1"
      )
      .get(`%${phoneDigits}`);
    if (dupPhone) {
      res.status(409).json({ error: `${rowLabel}: Mobile number ${phone} is already registered.` });
      return;
    }

    const full_name = [first_name, middle_name, last_name].filter(Boolean).join(' ').trim();
    normalizedRows.push({
      first_name,
      middle_name,
      last_name,
      full_name,
      phone,
      email,
      company,
      designation,
    });
  }

  const now = new Date().toISOString();
  const baseFeeInr = Math.round(Number(grp.slashed_per_member_inr || 6000));
  const gstAmountInr = Math.round(baseFeeInr * 0.18);
  const lockedFeeInr = baseFeeInr + gstAmountInr;
  const createdDelegates: {
    id: string;
    registrationNumber: string;
    opaqueQrToken: string;
    email: string;
    fullName: string;
    company: string;
    designation: string;
    phone: string;
  }[] = [];

  const insertAll = db.transaction(() => {
    const baseConfirmedCount = (
      db.prepare('SELECT COUNT(*) as c FROM Registrations WHERE registration_number IS NOT NULL').get() as {
        c: number;
      }
    ).c;

    normalizedRows.forEach((m, i) => {
      const id = `reg_${crypto.randomUUID()}`;
      const opaqueQrToken = crypto.randomBytes(24).toString('hex');
      const registrationNumber = `MIG27-${1001 + baseConfirmedCount + i}`;
      const avatarSvg = buildInitialsAvatarSvg(m.full_name);

      db.prepare(`
        INSERT INTO Registrations (
          id, registration_number, opaque_qr_token,
          first_name, middle_name, last_name, full_name, email, phone,
          company, gstin, wants_gst_invoice, billing_address,
          is_mig_member, mig_member_number, interested_mig_national_membership,
          referral_code, referral_member_name, designation, industry, city, state,
          category_id, category_name_snapshot,
          base_fee_inr, stay_option, stay_fee_inr, pickup_drop_option,
          subtotal_fee_inr, gst_amount_inr, locked_fee_inr,
          profile_image_data,
          consent_processing, consent_terms, consent_public_profile, consent_public_photo,
          marketing_preferences_json,
          registration_status, payment_status, is_test_payment, group_booking_id,
          created_at, confirmed_at
        ) VALUES (
          @id, @registration_number, @opaque_qr_token,
          @first_name, @middle_name, @last_name, @full_name, @email, @phone,
          @company, '', 0, '',
          0, '', 0,
          '', '', @designation, 'Other', 'Pune', 'Maharashtra',
          'cat_non_member', 'Delegate',
          @base_fee_inr, 'NONE', 0, 'NONE',
          @subtotal_fee_inr, @gst_amount_inr, @locked_fee_inr,
          @profile_image_data,
          1, 1, 1, 1,
          '{"email":true,"whatsapp":true,"sms":false,"partner_updates":true}',
          'CONFIRMED', 'PAID', 0, @group_booking_id,
          @created_at, @confirmed_at
        )
      `).run({
        id,
        registration_number: registrationNumber,
        opaque_qr_token: opaqueQrToken,
        first_name: m.first_name,
        middle_name: m.middle_name,
        last_name: m.last_name,
        full_name: m.full_name,
        email: m.email,
        phone: m.phone,
        company: m.company,
        designation: m.designation,
        base_fee_inr: baseFeeInr,
        subtotal_fee_inr: baseFeeInr,
        gst_amount_inr: gstAmountInr,
        locked_fee_inr: lockedFeeInr,
        profile_image_data: avatarSvg,
        group_booking_id: grp.id,
        created_at: now,
        confirmed_at: now,
      });

      createdDelegates.push({
        id,
        registrationNumber,
        opaqueQrToken,
        email: m.email,
        fullName: m.full_name,
        company: m.company,
        designation: m.designation,
        phone: m.phone,
      });
    });
  });

  insertAll();

  // Send standard registration email + Group Booking My Pass instructions to each newly added delegate
  const appUrl = resolvePublicOrigin(req);
  for (const del of createdDelegates) {
    const ticketUrl = `${appUrl}/?ticket=${del.opaqueQrToken}`;
    sendTransactionalEmail({
      registrationId: del.id,
      recipientEmail: del.email,
      templateType: 'REGISTRATION_CONFIRMATION',
      subject: `Confirmed [${del.registrationNumber}] — Your MIG BIZCON 2027 Delegate Pass (${grp.group_name})`,
      heading: `You're Confirmed for MIG BIZCON 2027!`,
      bodyLines: [
        `Dear ${del.fullName},`,
        `You have been registered as a Delegate under the <strong>${grp.group_name}</strong> group booking for <strong>MIG BIZCON 2027 — FUTURE FORWARD &gt;&gt;</strong>!`,
        `<strong>Registration Number:</strong> <code>${del.registrationNumber}</code><br/><strong>Delegate:</strong> ${del.fullName} (${del.designation}, ${del.company})<br/><strong>Dates &amp; Venue:</strong> 08–09 January 2027 · FLAME University, Lavale, Pune`,
        `<strong>How to View &amp; Complete Your Pass Details (Photo, City/State, Stay &amp; GST Invoice):</strong><br/>1. Visit <a href="${appUrl}" style="color:#00AEEF;">${appUrl}</a> and click <strong>My Pass</strong>.<br/>2. Enter your <strong>Email ID</strong> (<code>${del.email}</code>) along with your <strong>Registration Number</strong> (<code>${del.registrationNumber}</code>) or <strong>Phone Number</strong> — or use <strong>Sign in with Email OTP</strong>.<br/>3. Sign in to check/update your profile photo &amp; details, optionally book Stay, and download your <strong>GST Invoice</strong> and <strong>Pass PDF</strong>.`,
      ],
      ctaLabel: 'OPEN MY PASS & GST INVOICE',
      ctaUrl: ticketUrl,
    });
  }

  const updatedMembers = getGroupMembersList(grp.id);
  res.status(201).json({
    ok: true,
    addedCount: createdDelegates.length,
    members: updatedMembers,
    remainingSeats: Math.max(0, Number(grp.member_count) - updatedMembers.length),
  });
});

app.post('/api/tickets/:token/stay-checkout', (req: Request, res: Response) => {
  const token = String(req.params.token || '').trim();
  const reg = db.prepare('SELECT * FROM Registrations WHERE opaque_qr_token = ?').get(token) as
    | Record<string, any>
    | undefined;

  if (!reg) {
    res.status(404).json({ error: 'Registration not found.' });
    return;
  }
  if (reg.registration_status !== 'CONFIRMED' || reg.payment_status !== 'PAID') {
    res.status(400).json({ error: 'Delegate pass must be confirmed before booking stay.' });
    return;
  }
  if (reg.stay_option && reg.stay_option !== 'NONE') {
    res.status(409).json({ error: 'A stay option is already booked on this registration.' });
    return;
  }

  const requestedStayId = String(req.body?.stayOption || '').trim();
  const settings = getParsedEventSettings();
  const DEFAULT_STAY_OPTIONS: Record<string, { id: string; price_inr: number; label: string }> = {
    FLAME_UNIVERSITY: {
      id: 'FLAME_UNIVERSITY',
      price_inr: 2000,
      label: 'FLAME University Campus Stay (Dual Occupancy)',
    },
    OXFORD_GOLF_CLUB: {
      id: 'OXFORD_GOLF_CLUB',
      price_inr: 5000,
      label: 'Oxford Golf Club / Resort (Dual Occupancy)',
    },
  };
  const stayOpt =
    (settings.stay_options || []).find((s: any) => s.id === requestedStayId) ||
    DEFAULT_STAY_OPTIONS[requestedStayId];
  if (!stayOpt || stayOpt.id === 'NONE' || Number(stayOpt.price_inr || 0) <= 0) {
    res.status(400).json({ error: 'Please select a valid stay option.' });
    return;
  }

  const stayFeeInr = Math.round(Number(stayOpt.price_inr));
  const stayGstInr = Math.round(stayFeeInr * 0.18);
  const totalStayInr = stayFeeInr + stayGstInr;
  const orderId = `STAY-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const now = new Date().toISOString();

  const gw = getGatewayCredentials();
  if (!gw.isConfigured) {
    db.prepare(`
      UPDATE Registrations
      SET stay_option = @stay_option,
          stay_fee_inr = @stay_fee_inr,
          subtotal_fee_inr = subtotal_fee_inr + @stay_fee_inr,
          gst_amount_inr = gst_amount_inr + @stay_gst_inr,
          locked_fee_inr = locked_fee_inr + @add_total
      WHERE id = @reg_id
    `).run({
      stay_option: stayOpt.id,
      stay_fee_inr: stayFeeInr,
      stay_gst_inr: stayGstInr,
      add_total: totalStayInr,
      reg_id: reg.id,
    });
    const updatedReg = db.prepare('SELECT * FROM Registrations WHERE id = ?').get(reg.id) as Record<string, any>;
    void sendAccommodationConfirmationEmail({
      reg: updatedReg,
      stayOptionId: stayOpt.id,
      stayFeeInr,
      stayGstInr,
      totalStayInr,
      trackingId: `TEST_${orderId}`,
      orderId,
      appUrl: resolvePublicOrigin(req),
    });
    res.json({ ok: true, testConfirmed: true, stayOption: stayOpt.id, totalStayInr });
    return;
  }

  db.prepare(`
    INSERT INTO PaymentTransactions (
      id, registration_id, gateway, mode, reference_id, amount_paise, amount_inr, currency, status, gateway_response_json, created_at, updated_at
    ) VALUES (
      @id, @registration_id, 'CCAVENUE', @mode, @reference_id, @amount_paise, @amount_inr, 'INR', 'PENDING', @gateway_response_json, @now, @now
    )
  `).run({
    id: `tx_${crypto.randomUUID()}`,
    registration_id: reg.id,
    mode: gw.mode,
    reference_id: orderId,
    amount_paise: totalStayInr * 100,
    amount_inr: totalStayInr,
    gateway_response_json: JSON.stringify({
      stayOption: stayOpt.id,
      stayFeeInr,
      stayGstInr,
    }),
    now,
  });

  const bundle = buildCcavenueCheckoutBundle(
    {
      ...reg,
      locked_fee_inr: totalStayInr,
    },
    orderId,
    req
  );

  res.json({
    ok: true,
    totalStayInr,
    ccavenue: bundle,
  });
});

// ----------------------------------------------------------------------------
// VENTURES & MENTORS (V&M) — CONFIG, APPLICATIONS & ADMIN SCREENING
// ----------------------------------------------------------------------------
const VM_UPLOADS_DIR = path.resolve(path.dirname(DB_PATH), 'vm_uploads');
const DEFAULT_VM_CONFIG = {
  title: 'VENTURES & MENTORS',
  subtitle: 'Beyond Funding — Access to Customers, Capital, Collaboration and Business Opportunities.',
  purpose:
    "Pitch your idea to the MIG business community. Tell us what you need, whether it's a first buyer, a pilot partner or an investor.",
  final_presentations_label: '9 JANUARY 2027 / FLAME UNIVERSITY, PUNE',
  about_paragraphs: [
    'From early ideas to growing businesses, ventures with at least one Maheshwari founder or co-founder are welcome to apply.',
  ],
  sections: [
    {
      key: 'NEW_IDEA',
      name: 'Startup Pitch Session',
      who_can_apply:
        'From early ideas to growing businesses, ventures with at least one Maheshwari founder or co-founder are welcome to apply.',
      what_they_present:
        'The problem, your solution, a deck link and one specific ask (Customers, Capital, Collaboration, or Business opportunities).',
    },
  ],
  process_steps: [
    {
      heading: '01 Apply',
      body: 'Share the problem, your solution, a deck link and one specific ask.',
    },
    {
      heading: '02 Prepare',
      body: 'Shortlisted founders meet online and get help refining their pitch.',
    },
    {
      heading: '03 Pitch',
      body: 'Present in Pune and discuss next steps with potential partners.',
    },
  ],
  presentation_format_points: [
    'Customers — Seek a buyer willing to test your product.',
    'Capital — Explain how much you need and what it will fund.',
    'Collaboration — Find a partner to build a prototype or run a pilot.',
    'Business opportunities — Seek a distributor, supplier or first commercial order.',
  ],
  benefits: [
    'The three best business ideas will be recognised and rewarded.',
  ],
  new_idea_questions: [
    'Is a Maheshwari founder aged 35 or younger on 9 January 2027? Give name and age.',
    'Who is on the team? Include roles and relevant experience.',
    'Who is your target customer and what problem do you solve for them?',
    'How does your solution work? Why would customers choose it over alternatives?',
    'What progress can you show? If pre-launch, give your next milestone and target date.',
    'Name your current stage (idea, prototype, pilot, revenue or scaling).',
    'Describe your stage, including relevant figures, dates and results.',
    'Monthly revenue and growth (last three completed months in INR and MoM %, or N/A).',
    'What is your main request? Describe the person or organisation you want to meet.',
    'For a pilot, describe scope and timing. For funding, state the amount and use. If neither, skip.',
    'Share a pitch deck link and an optional one-minute video link. Enable reviewer access.',
    'Can a founder pitch in person at FLAME University, Pune, on 9 January 2027? (Yes / No)',
    'May MIG contact you and share this application with the selection panel? (Yes / No)',
    'Has this venture raised funding before? Include the amount, year, source and type of funding for each round.',
    'Who are your direct and indirect competitors? Name them and explain how your solution differs from theirs.',
    'Have you founded or helped incubate any other ventures? Include past and current ventures, your role and the status of each.',
  ],
};

function getParsedVmConfig() {
  const row = db.prepare('SELECT config_json FROM VmConfig WHERE id = 1').get() as
    | { config_json: string }
    | undefined;
  if (!row) {
    db.prepare('INSERT INTO VmConfig (id, config_json, updated_at) VALUES (1, ?, ?)').run(
      JSON.stringify(DEFAULT_VM_CONFIG),
      new Date().toISOString()
    );
    return DEFAULT_VM_CONFIG;
  }
  try {
    const parsed = JSON.parse(row.config_json);
    const merged = { ...DEFAULT_VM_CONFIG, ...parsed };
    // Strip legacy jury and Scaling Family Business (SCALE_UP) fields from persisted config
    const hasLegacyFields =
      'jury_members' in parsed ||
      'jury_note' in parsed ||
      'scale_up_questions' in parsed ||
      parsed.subtitle === 'A platform for startups to present new business ideas.' ||
      (Array.isArray(parsed.sections) && parsed.sections.some((s: any) => s?.key === 'SCALE_UP'));
    if (hasLegacyFields) {
      delete (merged as any).jury_members;
      delete (merged as any).jury_note;
      delete (merged as any).scale_up_questions;
      merged.subtitle = DEFAULT_VM_CONFIG.subtitle;
      merged.purpose = DEFAULT_VM_CONFIG.purpose;
      merged.final_presentations_label = DEFAULT_VM_CONFIG.final_presentations_label;
      merged.about_paragraphs = DEFAULT_VM_CONFIG.about_paragraphs;
      merged.sections = DEFAULT_VM_CONFIG.sections;
      merged.process_steps = DEFAULT_VM_CONFIG.process_steps;
      merged.presentation_format_points = DEFAULT_VM_CONFIG.presentation_format_points;
      merged.benefits = DEFAULT_VM_CONFIG.benefits;
      merged.new_idea_questions = DEFAULT_VM_CONFIG.new_idea_questions;
      db.prepare('UPDATE VmConfig SET config_json = ?, updated_at = ? WHERE id = 1').run(
        JSON.stringify(merged),
        new Date().toISOString()
      );
    }
    return merged;
  } catch {
    return DEFAULT_VM_CONFIG;
  }
}

app.get('/api/public/vm-config', (_req: Request, res: Response) => {
  res.json({ config: getParsedVmConfig() });
});

app.post('/api/public/vm-applications', (req: Request, res: Response) => {
  const b = req.body || {};
  const sectionKey = 'NEW_IDEA';

  const fullName = String(b.full_name || '').trim();
  const phone = normalize10DigitPhone(b.phone);
  const email = sanitizeEmailInput(b.email);
  const city = String(b.city || '').trim();
  const ventureName = String(b.venture_name || '').trim();
  const websiteOrLinkedin = String(b.website_or_linkedin || '').trim();
  const currentRole = String(b.current_role || 'Founder').trim() || 'Founder';
  const mediaLink = String(b.media_link || '').trim();
  const attachmentName = String(b.attachment_name || '').trim();
  const attachmentDataUrl = String(b.attachment_data_url || '').trim();
  const registrationId = String(b.registration_id || '').trim();
  const answers = Array.isArray(b.answers) ? b.answers : [];

  if (!fullName || phone.length !== 10 || !isRelaxedEmail(email) || !city || !ventureName) {
    res.status(400).json({
      error: 'Please complete all required applicant details (Founder Name, 10-digit Mobile, Email, City, and Venture Name).',
    });
    return;
  }

  const vmConfig = getParsedVmConfig();
  const expectedQuestions = vmConfig.new_idea_questions;
  const normalizedAnswers =
    answers.length > 0
      ? answers.map((a: any, idx: number) => ({
          question: String(a?.question || expectedQuestions[idx] || `Question ${idx + 1}`),
          answer: String(a?.answer ?? a ?? '').trim(),
        }))
      : expectedQuestions.map((q: string) => ({ question: q, answer: '' }));

  const id = `vma_${crypto.randomUUID()}`;
  const count = (db.prepare('SELECT COUNT(*) as c FROM VmApplications').get() as { c: number }).c;
  const applicationRef = `VM27-${1001 + count}`;
  const sectionLabel = 'Startup Track — New Business Idea';
  const now = new Date().toISOString();

  let attachmentPath = '';
  let attachmentMime = '';
  if (attachmentDataUrl.startsWith('data:') && attachmentDataUrl.includes(';base64,')) {
    try {
      fs.mkdirSync(VM_UPLOADS_DIR, { recursive: true });
      const commaIdx = attachmentDataUrl.indexOf(',');
      const meta = attachmentDataUrl.slice(5, commaIdx);
      attachmentMime = meta.split(';')[0] || 'application/octet-stream';
      const ext = (attachmentName.split('.').pop() || 'bin').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'bin';
      const safeFileName = `${applicationRef}_${Date.now()}.${ext}`;
      const fullPath = path.join(VM_UPLOADS_DIR, safeFileName);
      fs.writeFileSync(fullPath, Buffer.from(attachmentDataUrl.slice(commaIdx + 1), 'base64'));
      attachmentPath = safeFileName;
    } catch (err) {
      console.error('V&M attachment save error:', err);
    }
  }

  db.prepare(`
    INSERT INTO VmApplications (
      id, application_ref, section_key, section_label,
      full_name, phone, email, city, venture_name, website_or_linkedin, current_role,
      media_link, attachment_name, attachment_path, attachment_mime,
      answers_json, screening_status, registration_id, created_at
    ) VALUES (
      @id, @application_ref, @section_key, @section_label,
      @full_name, @phone, @email, @city, @venture_name, @website_or_linkedin, @current_role,
      @media_link, @attachment_name, @attachment_path, @attachment_mime,
      @answers_json, 'SUBMITTED', @registration_id, @created_at
    )
  `).run({
    id,
    application_ref: applicationRef,
    section_key: sectionKey,
    section_label: sectionLabel,
    full_name: fullName,
    phone,
    email,
    city,
    venture_name: ventureName,
    website_or_linkedin: websiteOrLinkedin,
    current_role: currentRole,
    media_link: mediaLink,
    attachment_name: attachmentName,
    attachment_path: attachmentPath,
    attachment_mime: attachmentMime,
    answers_json: JSON.stringify(normalizedAnswers),
    registration_id: registrationId,
    created_at: now,
  });

  const appUrl = resolvePublicOrigin(req);
  sendTransactionalEmail({
    registrationId: registrationId || `VM_${id}`,
    recipientEmail: email,
    templateType: 'REGISTRATION_CONFIRMATION',
    subject: `V&M Application Received [${applicationRef}] — ${sectionLabel}`,
    heading: `Ventures & Mentors Application Received`,
    bodyLines: [
      `Dear ${fullName},`,
      `Thank you for applying to <strong>Ventures &amp; Mentors (V&amp;M)</strong> at <strong>MIG BIZCON 2027</strong>.`,
      `<strong>Application Reference:</strong> <code>${applicationRef}</code><br/><strong>Section:</strong> ${sectionLabel}<br/><strong>Business / Venture:</strong> ${ventureName} (${city})`,
      `Your application will be reviewed by the MIG jury for screening. Selected finalists will present on <strong>${vmConfig.final_presentations_label}</strong>.`,
    ],
    ctaLabel: 'VIEW VENTURES & MENTORS',
    ctaUrl: `${appUrl}/ventures-mentors`,
  });

  res.status(201).json({
    ok: true,
    applicationRef,
    sectionLabel,
    message: `Your Ventures & Mentors application (${applicationRef}) for ${sectionLabel} has been submitted successfully. A confirmation email has been sent to ${email}.`,
  });
});

app.get(
  '/api/admin/vm-config',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (_req: Request, res: Response) => {
    res.json({ config: getParsedVmConfig() });
  }
);

app.put(
  '/api/admin/vm-config',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const current = getParsedVmConfig();
    const nextConfig = { ...current, ...(req.body?.config || req.body || {}) };
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO VmConfig (id, config_json, updated_at)
      VALUES (1, @config_json, @updated_at)
      ON CONFLICT(id) DO UPDATE SET config_json = @config_json, updated_at = @updated_at
    `).run({
      config_json: JSON.stringify(nextConfig),
      updated_at: now,
    });

    recordAuditLog(session, 'UPDATE_VM_CONFIG', 'VmConfig/1', { updated_at: now });
    res.json({ ok: true, config: nextConfig });
  }
);

app.get(
  '/api/admin/vm-applications',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const section = String(req.query.section || '').trim();
    const status = String(req.query.status || '').trim();
    let sql = 'SELECT * FROM VmApplications WHERE 1=1';
    const params: any[] = [];
    if (section === 'SCALE_UP' || section === 'NEW_IDEA') {
      sql += ' AND section_key = ?';
      params.push(section);
    }
    if (status) {
      sql += ' AND screening_status = ?';
      params.push(status);
    }
    sql += ' ORDER BY created_at DESC';

    const rows = db.prepare(sql).all(...params) as Record<string, any>[];
    const applications = rows.map((r) => {
      let answers = [];
      try {
        answers = JSON.parse(r.answers_json || '[]');
      } catch {
        answers = [];
      }
      return {
        ...r,
        answers,
        has_attachment: Boolean(r.attachment_path),
      };
    });
    res.json({ applications });
  }
);

app.get(
  '/api/admin/vm-applications/:id/attachment',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    const appRow = db
      .prepare('SELECT attachment_name, attachment_path, attachment_mime FROM VmApplications WHERE id = ?')
      .get(id) as Record<string, any> | undefined;

    if (!appRow || !appRow.attachment_path) {
      res.status(404).json({ error: 'Attachment not found.' });
      return;
    }

    const safeFile = path.basename(String(appRow.attachment_path));
    const fullPath = path.join(VM_UPLOADS_DIR, safeFile);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Attachment file not found on disk.' });
      return;
    }

    if (appRow.attachment_mime) {
      res.setHeader('Content-Type', appRow.attachment_mime);
    }
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${String(appRow.attachment_name || safeFile).replace(/"/g, '')}"`
    );
    res.sendFile(fullPath);
  }
);

app.patch(
  '/api/admin/vm-applications/:id/decision',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const id = String(req.params.id || '').trim();
    const screeningStatus = String(req.body?.screening_status || '').trim();
    const screeningNotes = String(req.body?.screening_notes || '').trim();

    const validStatuses = ['SUBMITTED', 'SHORTLISTED', 'SELECTED_FINALIST', 'NOT_SELECTED'];
    if (!validStatuses.includes(screeningStatus)) {
      res.status(400).json({ error: 'Invalid screening decision status.' });
      return;
    }

    const existing = db.prepare('SELECT * FROM VmApplications WHERE id = ?').get(id) as Record<string, any> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Application not found.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE VmApplications
      SET screening_status = @status,
          screening_notes = @notes,
          screened_by = @by,
          screened_at = @at
      WHERE id = @id
    `).run({
      status: screeningStatus,
      notes: screeningNotes,
      by: session.email,
      at: now,
      id,
    });

    recordAuditLog(session, 'VM_SCREENING_DECISION', `VmApplications/${id}`, {
      application_ref: existing.application_ref,
      applicant: existing.full_name,
      section: existing.section_label,
      screening_status: screeningStatus,
      screening_notes: screeningNotes,
    });

    res.json({ ok: true });
  }
);

app.post('/api/tickets/:token/expo-request', (req: Request, res: Response) => {
  const token = String(req.params.token || '').trim();
  const reg = db
    .prepare('SELECT * FROM Registrations WHERE opaque_qr_token = ?')
    .get(token) as Record<string, any> | undefined;

  if (!reg) {
    res.status(404).json({ error: 'Registration not found.' });
    return;
  }
  if (reg.expo_stall_status === 'ALLOTTED') {
    res.status(409).json({ error: 'A Business Expo stall has already been allotted to you.' });
    return;
  }
  if (reg.expo_stall_status === 'PENDING') {
    res.status(409).json({ error: 'Your Business Expo stall request is already pending approval.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE Registrations
    SET interested_business_expo = 1,
        expo_stall_status = 'PENDING',
        expo_requested_at = @now
    WHERE id = @id
  `).run({ now, id: reg.id });

  res.json({
    ok: true,
    expo_stall_status: 'PENDING',
    message: 'Your Business Expo stall request for 9th January 2027 has been submitted for approval.',
  });
});

app.get(
  '/api/admin/expo',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (_req: Request, res: Response) => {
    const rows = db
      .prepare(
        `SELECT id, registration_number, full_name, email, phone, company, designation,
                industry, city, state, registration_status, payment_status,
                interested_business_expo, expo_stall_status, expo_requested_at, expo_decided_at, created_at
         FROM Registrations
         WHERE (interested_business_expo = 1 OR expo_stall_status != 'NONE')
           AND registration_status != 'CANCELLED'
         ORDER BY COALESCE(NULLIF(expo_requested_at, ''), created_at) DESC`
      )
      .all() as Record<string, any>[];

    const normalized = rows.map((r) => ({
      ...r,
      expo_stall_status:
        r.expo_stall_status && r.expo_stall_status !== 'NONE' ? r.expo_stall_status : 'PENDING',
    }));

    const industryCounts: Record<string, { total: number; pending: number; allotted: number }> = {};
    for (const r of normalized) {
      const ind = String(r.industry || 'Other').trim() || 'Other';
      if (!industryCounts[ind]) {
        industryCounts[ind] = { total: 0, pending: 0, allotted: 0 };
      }
      if (r.expo_stall_status === 'PENDING') {
        industryCounts[ind].pending++;
        industryCounts[ind].total++;
      } else if (r.expo_stall_status === 'ALLOTTED') {
        industryCounts[ind].allotted++;
        industryCounts[ind].total++;
      }
    }

    res.json({
      requests: normalized,
      industryCounts,
      reservedVmStalls: 10,
    });
  }
);

app.post(
  '/api/admin/expo/:id/decision',
  requireRole(['SUPER_ADMIN', 'REGISTRATION_ADMIN']),
  (req: Request, res: Response) => {
    const session = (req as any).adminSession as AdminSession;
    const regId = String(req.params.id || '').trim();
    const decision = req.body?.decision === 'ALLOTTED' ? 'ALLOTTED' : req.body?.decision === 'REJECTED' ? 'REJECTED' : '';
    if (!decision) {
      res.status(400).json({ error: 'Decision must be ALLOTTED or REJECTED.' });
      return;
    }

    const reg = db.prepare('SELECT * FROM Registrations WHERE id = ?').get(regId) as Record<string, any> | undefined;
    if (!reg) {
      res.status(404).json({ error: 'Registration not found.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE Registrations
      SET interested_business_expo = 1,
          expo_stall_status = @decision,
          expo_decided_at = @now
      WHERE id = @id
    `).run({ decision, now, id: regId });

    recordAuditLog(session, 'EXPO_STALL_DECISION', `Registrations/${regId}`, {
      full_name: reg.full_name,
      company: reg.company,
      industry: reg.industry,
      decision,
    });

    if (decision === 'ALLOTTED') {
      const appUrl = resolvePublicOrigin(req);
      sendTransactionalEmail({
        registrationId: reg.id,
        recipientEmail: reg.email,
        templateType: 'EVENT_REMINDER',
        subject: `Business Expo Stall Allotted — MIG BIZCON 2027 (9th January 2027)`,
        heading: 'Your Business Expo Stall Has Been Allotted!',
        bodyLines: [
          `Dear ${reg.full_name},`,
          `We are pleased to inform you that your Business Expo stall for <strong>${reg.company}</strong> (${reg.industry || 'Industry'}) on <strong>9th January 2027</strong> at <strong>MIG BIZCON 2027</strong> has been <strong>allotted</strong>.`,
          `An 8×8 ft stall space will be provided, grouped by industry.`,
          `Our team will be in touch with you shortly regarding further details, including participant passes and setup instructions.`,
        ],
        ctaLabel: 'VIEW MY PASS',
        ctaUrl: `${appUrl}/mypass?ticket=${encodeURIComponent(reg.opaque_qr_token)}`,
      });
    }

    res.json({ ok: true, decision });
  }
);

// ============================================================================
// 5B. 3-DAY AUTO-REMINDER JOB FOR UNPAID REGISTRATIONS
// ============================================================================
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

function runUnpaidPaymentReminders() {
  try {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const appUrl = (process.env.APP_URL || 'https://migindia.org').replace(/\/+$/, '');

    const pendingRegs = db
      .prepare(
        `SELECT * FROM Registrations
         WHERE registration_status != 'CONFIRMED'
           AND payment_status != 'PAID'
           AND registration_status != 'CANCELLED'
           AND email != ''`
      )
      .all() as Record<string, any>[];

    let sentCount = 0;
    for (const reg of pendingRegs) {
      const baselineStr = String(reg.last_payment_reminder_at || reg.created_at || '').trim();
      const baselineMs = Date.parse(baselineStr);
      if (!Number.isFinite(baselineMs)) continue;
      if (nowMs - baselineMs < THREE_DAYS_MS) continue;

      const payNowUrl = `${appUrl}/api/tickets/${encodeURIComponent(reg.opaque_qr_token)}/pay-now`;
      const myPassUrl = `${appUrl}/mypass?ticket=${encodeURIComponent(reg.opaque_qr_token)}`;
      const amountInr = Number(reg.locked_fee_inr || 0).toLocaleString('en-IN');

      sendTransactionalEmail({
        registrationId: reg.id,
        recipientEmail: reg.email,
        templateType: 'PAYMENT_REMINDER',
        subject: `Reminder: Complete Your MIG BIZCON 2027 Registration Payment (₹${amountInr})`,
        heading: 'Complete Your MIG BIZCON 2027 Registration',
        bodyLines: [
          `Dear ${reg.full_name},`,
          `Your registration for <strong>MIG BIZCON 2027 — FUTURE FORWARD &gt;&gt;</strong> (${reg.category_name_snapshot}) is currently awaiting payment of <strong>₹${amountInr}</strong> (incl. 18% GST).`,
          `Click the button below to proceed directly to <strong>CCAvenue Secure Payment</strong> and instantly unlock your Delegate Pass, QR Code, and GST Invoice.`,
          `You can also manage your registration anytime at <a href="${myPassUrl}" style="color:#00AEEF;">${myPassUrl}</a>.`,
        ],
        ctaLabel: 'PAY NOW VIA CCAVENUE >>',
        ctaUrl: payNowUrl,
      });

      db.prepare('UPDATE Registrations SET last_payment_reminder_at = ? WHERE id = ?').run(nowIso, reg.id);
      sentCount++;
    }

    if (sentCount > 0) {
      console.log(`[Payment Reminder] Dispatched ${sentCount} 3-day payment reminder email(s).`);
    }
  } catch (err) {
    console.error('[Payment Reminder] Job error:', err);
  }
}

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
    setTimeout(runUnpaidPaymentReminders, 15000);
    setInterval(runUnpaidPaymentReminders, 6 * 60 * 60 * 1000);
  });
}

startServer();
