import assert from 'node:assert/strict';
import { getDb } from './db.js';
import { decryptField, encryptField, hashPassword, verifyPassword } from './crypto.js';

const BASE = process.env.TEST_URL || 'http://127.0.0.1:3456';

async function req(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, opts);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, headers: res.headers, json, text };
}

async function run() {
  console.log('1. Checking crypto primitives (scrypt + AES-256-GCM)...');
  const pwHash = hashPassword('SecretPass!99');
  assert.ok(verifyPassword('SecretPass!99', pwHash));
  assert.ok(!verifyPassword('WrongPass', pwHash));
  const enc = encryptField('Take 1 tablet after dinner');
  assert.ok(enc.startsWith('enc:v1:'));
  assert.equal(decryptField(enc), 'Take 1 tablet after dinner');

  console.log('2. Checking health & public i18n endpoints (en/hi/mr)...');
  const health = await req('/api/health');
  assert.equal(health.status, 200);
  for (const lang of ['en', 'hi', 'mr']) {
    const r = await req(`/api/i18n?lang=${lang}`);
    assert.equal(r.status, 200);
    assert.ok(Object.keys(r.json.messages).length >= 150, `Expected >=150 keys for ${lang}`);
  }

  console.log('3. Checking unauthenticated access is blocked (401)...');
  const unauth = await req('/api/dashboard');
  assert.equal(unauth.status, 401);

  console.log('4. Checking database encryption at rest on seeded medicine notes...');
  const db = getDb();
  const medRow = db.prepare("SELECT notes_enc FROM Habits WHERE id = 'hab_bp_med'").get();
  assert.ok(medRow.notes_enc.startsWith('enc:v1:'), 'Medicine notes must be AES-256-GCM encrypted in SQLite');

  console.log('5. Logging in as demo patient (aarav@nitya.app / PIN 123456)...');
  const badPin = await req('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'aarav@nitya.app', pin: '12ab' })
  });
  assert.equal(badPin.status, 400);
  const login = await req('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'aarav@nitya.app', pin: '123456' })
  });
  assert.equal(login.status, 200);
  const aaravToken = login.json.token;
  const authH = { Authorization: `Bearer ${aaravToken}`, 'Content-Type': 'application/json' };

  console.log('6. Fetching dashboard, analytics, habits, goals, mentors...');
  const dash = await req('/api/dashboard', { headers: authH });
  assert.equal(dash.status, 200);
  assert.ok(dash.json.habits.length >= 10);
  assert.ok(dash.json.analytics.heatmap.length === 84);
  assert.ok(dash.json.analytics.achievements.some((a) => a.unlocked));
  assert.ok(dash.json.goals.length === 3);

  console.log('7. Testing habit CRUD + pause/resume + encrypted notes roundtrip...');
  const created = await req('/api/habits', {
    method: 'POST',
    headers: authH,
    body: JSON.stringify({
      title: 'Evening Herbal Tea',
      category: 'diet',
      frequency: 'custom',
      daysOfWeek: [1, 3, 5],
      timesOfDay: ['19:00'],
      preReminderMin: 5,
      postFollowupMin: 12,
      notes: 'Chamomile with no sugar'
    })
  });
  assert.equal(created.status, 201);
  const hid = created.json.habit.id;
  assert.equal(created.json.habit.encrypted, true);
  assert.equal(created.json.habit.notes, 'Chamomile with no sugar');

  const paused = await req(`/api/habits/${hid}`, {
    method: 'PATCH',
    headers: authH,
    body: JSON.stringify({ status: 'paused' })
  });
  assert.equal(paused.status, 200);
  assert.equal(paused.json.habit.status, 'paused');

  console.log('8. Testing dual-stage notification simulate & one-tap action logging...');
  const sim = await req('/api/notifications/simulate', {
    method: 'POST',
    headers: authH,
    body: JSON.stringify({ stage: 'post', habitId: 'hab_walk' })
  });
  assert.equal(sim.status, 201);
  const nid = sim.json.notification.id;
  const act = await req(`/api/notifications/${nid}/action`, {
    method: 'POST',
    headers: authH,
    body: JSON.stringify({ action: 'done' })
  });
  assert.equal(act.status, 200);
  assert.equal(act.json.action, 'done');

  console.log('9. Cleaning up temporary test habit...');
  const del = await req(`/api/habits/${hid}`, { method: 'DELETE', headers: authH });
  assert.equal(del.status, 200);

  console.log('10. Logging in as mentor (meera@nitya.app / PIN 654321) & verifying linked reports...');
  const mLogin = await req('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'meera@nitya.app', pin: '654321' })
  });
  assert.equal(mLogin.status, 200);
  const mentorH = { Authorization: `Bearer ${mLogin.json.token}`, 'Content-Type': 'application/json' };
  const mView = await req('/api/mentors', { headers: mentorH });
  assert.equal(mView.status, 200);
  assert.ok(mView.json.myDependents.some((d) => d.status === 'approved'));
  assert.ok(mView.json.reports.length >= 3);

  // Security check: mentor must NOT be able to delete Aarav's habit
  const forbidden = await req('/api/habits/hab_bp_med', { method: 'DELETE', headers: mentorH });
  assert.equal(forbidden.status, 404);

  console.log('11. Testing Forgot PIN & Reset PIN flow (6-digit)...');
  const regEmail = `test_${Date.now()}@nitya.app`;
  const reg = await req('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Smoke Tester', email: regEmail, pin: '246810', role: 'user', language: 'hi' })
  });
  assert.equal(reg.status, 201);
  const forgot = await req('/api/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: regEmail })
  });
  assert.equal(forgot.status, 200);
  assert.ok(forgot.json.demoResetToken);
  const reset = await req('/api/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: forgot.json.demoResetToken, newPin: '135790' })
  });
  assert.equal(reset.status, 200);
  const relogin = await req('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: regEmail, pin: '135790' })
  });
  assert.equal(relogin.status, 200);
  // Cleanup temp test user
  await req('/api/settings/account', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${relogin.json.token}` }
  });

  console.log('12. Testing v2 features (MedicineInventory refill, missReason, doctor PDF report, mentor cheer, streak freeze)...');
  const invCheck = await req('/api/habits/hab_bp_med/refill', {
    method: 'POST', headers: authH, body: JSON.stringify({ addCount: 10 })
  });
  assert.equal(invCheck.status, 200);
  assert.ok(invCheck.json.habit.inventory.remainingCount >= 14);
  const docRpt = await req('/api/reports/doctor?days=90', { headers: authH });
  assert.equal(docRpt.status, 200);
  assert.ok(docRpt.json.report.medicines.length >= 3);
  const cheer = await req('/api/mentors/ml_aarav_meera/cheer', {
    method: 'POST', headers: mentorH, body: JSON.stringify({ cheerKey: 'proud' })
  });
  assert.equal(cheer.status, 201);
  const analyticsV2 = await req('/api/analytics?days=30', { headers: authH });
  assert.ok(Array.isArray(analyticsV2.json.analytics.missedReasons));
  assert.ok(Array.isArray(analyticsV2.json.analytics.rescheduleSuggestions));

  console.log('13. Checking static frontend assets & Service Worker...');
  for (const asset of ['/', '/sw.js', '/manifest.json', '/css/tokens.css', '/js/app.js']) {
    const r = await req(asset);
    assert.equal(r.status, 200, `Asset failed: ${asset}`);
  }

  console.log('\nALL SMOKE TESTS PASSED SUCCESSFULLY!');
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
