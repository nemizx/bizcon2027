/**
 * MIG BIZCON 2027 - sync members + entry pass links from prod into this sheet.
 *
 * Setup (once):
 *  1. Extensions > Apps Script, paste this file, save.
 *  2. Project Settings (gear) > Script properties > add  SYNC_TOKEN = <token>
 *  3. Run syncMembers once and approve the permissions.
 *  4. Triggers (clock icon) > Add trigger > syncMembers > Time-driven > Every 5 minutes.
 *
 * Rewrites the 'Members' and 'Registrations' tabs on each run. Do not type in those tabs.
 */
const API_URL = 'https://bizcon.migindia.org/api/integrations/sheet/members';
const TAB_NAME = 'Members';
const REG_TAB_NAME = 'Registrations';
const SHEET_ID = '1_xNnBYx6E3VWrHIy7ZVs47khcEhz8saNzaufUFxxIqc';

const HEADERS = [
  'SR. NO.', 'MEMBERSHIP NO.', 'FIRST NAME', 'LAST NAME', 'COUNTRY CODE', 'MOBILE NUMBER',
  'REDEMPTIONS (MAX 4)', 'USED AS MEMBER', 'USED AS REFERRAL',
  'REGISTRATION NO.', 'PASS STATUS', 'ENTRY PASS LINK',
];

const REG_HEADERS = [
  'REGISTERED AT', 'REGISTRATION NO.', 'FULL NAME', 'COUNTRY CODE', 'MOBILE', 'EMAIL', 'COMPANY', 'DESIGNATION',
  'CITY', 'STATE', 'CATEGORY', 'MIG MEMBERSHIP NO.', 'REFERRAL CODE', 'AMOUNT (INR)',
  'PAYMENT STATUS', 'CONFIRMED AT', 'ENTRY PASS LINK',
];

function syncMembers() {
  const token = PropertiesService.getScriptProperties().getProperty('SYNC_TOKEN');
  if (!token) throw new Error('Missing script property SYNC_TOKEN');

  const resp = UrlFetchApp.fetch(API_URL, {
    method: 'get',
    headers: { 'x-sync-token': token },
    muteHttpExceptions: true,
  });
  if (resp.getResponseCode() !== 200) {
    throw new Error('Sync failed: HTTP ' + resp.getResponseCode() + ' ' + resp.getContentText().slice(0, 200));
  }
  const data = JSON.parse(resp.getContentText());

  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(TAB_NAME) || ss.insertSheet(TAB_NAME);

  const rows = data.members.map(function (m) {
    return [
      m.sr_no, m.membership_no, m.first_name, m.last_name, m.country_code, "'" + m.mobile_number,
      m.redemptions, m.used_as_member, m.used_as_referral,
      m.registration_no, m.pass_status, m.pass_link,
    ];
  });

  sheet.clearContents();
  sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
  if (rows.length) {
    sheet.getRange(2, 1, rows.length, HEADERS.length).setValues(rows);
  }
  sheet.setFrozenRows(1);
  sheet.getRange(1, HEADERS.length + 2).setValue('Last sync: ' + data.generated_at);

  syncRegistrations_(ss, data.registrations || [], data.generated_at);
}

function syncRegistrations_(ss, regs, generatedAt) {
  const sheet = ss.getSheetByName(REG_TAB_NAME) || ss.insertSheet(REG_TAB_NAME);
  // Always oldest-first, whatever order the server sends (server code can change; this cannot).
  regs = regs.slice().sort(function (a, b) {
    return String(a.registered_at).localeCompare(String(b.registered_at));
  });
  const rows = regs.map(function (r) {
    return [
      r.registered_at, r.registration_no, r.full_name, r.country_code, "'" + r.phone, r.email, r.company, r.designation,
      r.city, r.state, r.category, r.mig_member_no, r.referral_code, r.amount_inr,
      r.payment_status, r.confirmed_at, r.pass_link,
    ];
  });
  sheet.clearContents();
  sheet.getRange(1, 1, 1, REG_HEADERS.length).setValues([REG_HEADERS]).setFontWeight('bold');
  if (rows.length) {
    sheet.getRange(2, 1, rows.length, REG_HEADERS.length).setValues(rows);
  }
  sheet.setFrozenRows(1);
  sheet.getRange(1, REG_HEADERS.length + 2).setValue('Last sync: ' + generatedAt);
}
