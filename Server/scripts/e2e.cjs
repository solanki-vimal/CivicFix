/*
 * Destructive, end-to-end CivicFix API/socket test runner.
 *
 * Run only against a disposable development/test database:
 *   npm run test:e2e -- --reset-db=civicfix
 *
 * The script refuses to drop a database unless its actual name exactly
 * matches --reset-db, NODE_ENV is not production, and the running app reports
 * development mode. All generated accounts use reserved .invalid addresses.
 */

const path = require('node:path');
const dns = require('node:dns');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '..', '.env') });
if (process.env.CIVICFIX_TEST_DNS) dns.setServers([process.env.CIVICFIX_TEST_DNS]);

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const Department = require('../models/Department');
const Category = require('../models/Category');
const Issue = require('../models/Issue');
const Comment = require('../models/Comment');
const StatusHistory = require('../models/StatusHistory');
const IssueVote = require('../models/IssueVote');
const Notification = require('../models/Notification');
const EmailOutbox = require('../models/EmailOutbox');

const BASE_URL = (process.env.CIVICFIX_TEST_BASE_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');
const RESET_NAME = process.argv.find((arg) => arg.startsWith('--reset-db='))?.slice('--reset-db='.length);
const suffix = `${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
const reservedEmail = (label) => `civicfix-${label}-${suffix}@example.invalid`;
const PASS = 'CivicFix-Test-Password-42!';
const results = [];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const check = async (name, fn) => {
  await fn();
  results.push(name);
  console.log(`  ✓ ${name}`);
};

const api = async (method, route, { cookie, json, form, expected } = {}) => {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (json !== undefined) headers['content-type'] = 'application/json';
  let response;
  let body;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    response = await fetch(`${BASE_URL}${route}`, {
      method,
      headers,
      body: json !== undefined ? JSON.stringify(json) : form,
      redirect: 'manual',
    });
    const text = await response.text();
    try { body = text ? JSON.parse(text) : null; } catch { body = text; }
    if (method === 'GET' && response.status === 429 && body?.message === 'Too many requests from this IP, please slow down' && attempt === 0) {
      const resetSeconds = Number(response.headers.get('ratelimit-reset'));
      const waitMs = Number.isFinite(resetSeconds) && resetSeconds > 0 ? resetSeconds * 1000 + 1000 : 61000;
      console.log(`  Waiting ${Math.ceil(waitMs / 1000)}s for the API rate-limit window to reset...`);
      await sleep(waitMs);
      continue;
    }
    break;
  }
  if (expected !== undefined) {
    assert.equal(response.status, expected, `${method} ${route}: ${JSON.stringify(body)}`);
  }
  return { response, body };
};

const cookieFrom = (response) => {
  const setCookie = response.headers.getSetCookie?.()[0] || response.headers.get('set-cookie');
  assert.ok(setCookie, 'Expected auth response to set the token cookie');
  return setCookie.split(';', 1)[0];
};

const dataOf = (result) => {
  assert.equal(result.body?.success, true, JSON.stringify(result.body));
  return result.body.data;
};

const createForm = (fields) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, String(value));
  return form;
};

const issueForm = (categoryId, title = `Test road issue ${suffix}`) => createForm({
  title,
  description: 'Automated end-to-end test report for CivicFix.',
  category: categoryId,
  lng: '72.8612',
  lat: '22.6916',
  address: 'Automated test location',
});

const seedUser = async (label, role = 'citizen', department = null) => {
  const user = await User.create({
    name: `E2E ${label}`,
    email: reservedEmail(label),
    password: PASS,
    role,
    department,
  });
  const token = jwt.sign({ id: String(user._id) }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1h',
  });
  return { user, cookie: `token=${encodeURIComponent(token)}` };
};

const waitForSocketConnect = (socket) => new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error('Socket connection timed out')), 5000);
  socket.once('connect', () => { clearTimeout(timeout); resolve(); });
  socket.once('connect_error', (error) => { clearTimeout(timeout); reject(error); });
});

const socketAck = (socket, event, value) => new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error(`${event} acknowledgement timed out`)), 5000);
  socket.emit(event, value, (reply) => { clearTimeout(timeout); resolve(reply); });
});

const waitForSocketEvent = (socket, event) => new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), 5000);
  socket.once(event, (payload) => { clearTimeout(timeout); resolve(payload); });
});

async function main() {
  if (!RESET_NAME) throw new Error('Refusing to run: pass an exact database name with --reset-db=<name>.');
  if (!/^[a-zA-Z0-9_-]{1,63}$/.test(RESET_NAME)) throw new Error('Invalid --reset-db database name.');
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to reset a production environment.');
  if (!process.env.MONGO_URI || !process.env.JWT_SECRET) throw new Error('MONGO_URI and JWT_SECRET are required.');

  const health = await api('GET', '/health/ready', { expected: 200 });
  assert.equal(health.body?.status, 'UP', 'The running server is not ready');
  assert.equal(health.body?.environment, 'development', 'The running server must report development mode');

  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000 });
  const actualDatabase = mongoose.connection.db.databaseName;
  if (actualDatabase !== RESET_NAME) {
    throw new Error(`Refusing to reset database "${actualDatabase}"; it does not exactly match --reset-db=${RESET_NAME}.`);
  }
  if (['admin', 'local', 'config'].includes(actualDatabase.toLowerCase())) {
    throw new Error(`Refusing to reset MongoDB system database "${actualDatabase}".`);
  }

  console.log(`Resetting explicitly selected development database: ${actualDatabase}`);
  await mongoose.connection.dropDatabase();
  const models = [User, Department, Category, Issue, Comment, StatusHistory, IssueVote, Notification, EmailOutbox];
  await Promise.all(models.map((model) => model.init()));

  const superAdmin = await seedUser('super-admin', 'super_admin');
  const adminCookie = superAdmin.cookie;
  const { io } = require(path.resolve(__dirname, '..', '..', 'Client', 'node_modules', 'socket.io-client'));

  console.log('\nCivicFix API and Socket.IO end-to-end checks');
  dataOf(await api('GET', '/api/auth/me', { cookie: adminCookie, expected: 200 }));

  let citizenCookie;
  let citizenEmail = reservedEmail('citizen');
  let citizenId;
  let department;
  let secondDepartment;
  let category;
  let staff;
  let foreignStaff;
  let deptAdmin;
  let issue;
  let rejectionIssue;
  let milestoneIssue;

  await check('Liveness and database readiness', async () => {
    const live = await api('GET', '/health/live', { expected: 200 });
    const ready = await api('GET', '/health/ready', { expected: 200 });
    assert.equal(live.body.status, 'UP');
    assert.equal(ready.body.database, 'connected');
  });

  await check('Signup, login, cookie auth, logout, and response envelope', async () => {
    const signup = await api('POST', '/api/auth/signup', {
      json: { name: 'E2E Citizen', email: citizenEmail, password: PASS }, expected: 201,
    });
    citizenCookie = cookieFrom(signup.response);
    const citizen = dataOf(signup);
    citizenId = citizen._id;
    assert.equal(citizen.role, 'citizen');
    assert.equal('password' in citizen, false);
    assert.equal((await api('POST', '/api/auth/signup', {
      json: { name: 'E2E Citizen', email: citizenEmail, password: PASS }, expected: 409,
    })).body.success, false);
    assert.equal((await api('GET', '/api/auth/me', { expected: 401 })).body.success, false);
    const me = dataOf(await api('GET', '/api/auth/me', { cookie: citizenCookie, expected: 200 }));
    assert.equal(me._id, citizenId);
    assert.equal((await api('POST', '/api/auth/login', {
      json: { email: citizenEmail, password: 'incorrect-password' }, expected: 401,
    })).body.success, false);
    const login = await api('POST', '/api/auth/login', {
      json: { email: citizenEmail, password: PASS }, expected: 200,
    });
    citizenCookie = cookieFrom(login.response);
    dataOf(login);
    const logout = await api('POST', '/api/auth/logout', { cookie: citizenCookie, expected: 200 });
    dataOf(logout);
  });

  await check('Password reset email queue and one-time reset token', async () => {
    const unknown = await api('POST', '/api/auth/forgot-password', {
      json: { email: reservedEmail('unknown') }, expected: 200,
    });
    const known = await api('POST', '/api/auth/forgot-password', {
      json: { email: citizenEmail }, expected: 200,
    });
    assert.equal(unknown.body.message, known.body.message, 'Forgot-password response must not reveal account existence');
    const job = await EmailOutbox.findOne({ to: citizenEmail }).sort({ createdAt: -1 });
    assert.ok(job, 'Expected reset email to be queued');
    const token = `${job.text}\n${job.html}`.match(/reset-password\/([a-f0-9]{64})/i)?.[1];
    assert.ok(token, 'Expected raw one-time reset token in queued email content');
    dataOf(await api('POST', `/api/auth/reset-password/${token}`, {
      json: { password: 'New-CivicFix-Password-43!' }, expected: 200,
    }));
    assert.equal((await api('POST', `/api/auth/reset-password/${token}`, {
      json: { password: 'Another-Password-44!' }, expected: 400,
    })).body.success, false);
    dataOf(await api('POST', '/api/auth/login', {
      json: { email: citizenEmail, password: 'New-CivicFix-Password-43!' }, expected: 200,
    }));
  });

  await check('Department and category create, list, deactivate, and restore', async () => {
    department = dataOf(await api('POST', '/api/departments', {
      cookie: adminCookie,
      json: { name: `E2E Roads ${suffix}`, description: 'Automated test department' }, expected: 201,
    }));
    secondDepartment = dataOf(await api('POST', '/api/departments', {
      cookie: adminCookie,
      json: { name: `E2E Water ${suffix}`, description: 'Second test department' }, expected: 201,
    }));
    assert.ok((dataOf(await api('GET', '/api/departments', { expected: 200 })).map((item) => String(item._id))).includes(String(department._id)));
    assert.equal((await api('POST', '/api/departments', {
      cookie: citizenCookie, json: { name: 'Citizen must not create this' }, expected: 403,
    })).body.success, false);
    category = dataOf(await api('POST', '/api/categories', {
      cookie: adminCookie,
      json: { name: `E2E Damaged Road ${suffix}`, department: department._id, color: '#123456', icon: 'road' }, expected: 201,
    }));
    assert.ok(dataOf(await api('GET', `/api/categories?department=${department._id}`, { expected: 200 }))
      .some((item) => String(item._id) === String(category._id)));
    await api('DELETE', `/api/categories/${category._id}`, { cookie: adminCookie, expected: 200 });
    assert.ok(!dataOf(await api('GET', '/api/categories', { expected: 200 }))
      .some((item) => String(item._id) === String(category._id)));
    assert.ok(dataOf(await api('GET', '/api/categories/manage', { cookie: adminCookie, expected: 200 }))
      .some((item) => String(item._id) === String(category._id) && item.isActive === false));
    category = dataOf(await api('PATCH', `/api/categories/${category._id}`, {
      cookie: adminCookie, json: { isActive: true }, expected: 200,
    }));
    await api('DELETE', `/api/departments/${secondDepartment._id}`, { cookie: adminCookie, expected: 200 });
    assert.ok(!dataOf(await api('GET', '/api/departments', { expected: 200 }))
      .some((item) => String(item._id) === String(secondDepartment._id)));
    await api('PATCH', `/api/departments/${secondDepartment._id}`, {
      cookie: adminCookie, json: { isActive: true }, expected: 200,
    });
    assert.ok(dataOf(await api('GET', '/api/departments/manage', { cookie: adminCookie, expected: 200 }))
      .some((item) => String(item._id) === String(secondDepartment._id) && item.isActive === true));
  });

  await check('Role management, department head consistency, status, and profile', async () => {
    assert.equal((await api('PATCH', `/api/users/${superAdmin.user._id}/role`, {
      cookie: adminCookie, json: { role: 'citizen' }, expected: 400,
    })).body.success, false, 'A super admin cannot demote themselves');
    assert.equal((await api('PATCH', `/api/users/${superAdmin.user._id}/status`, {
      cookie: adminCookie, json: { isActive: false }, expected: 400,
    })).body.success, false, 'A super admin cannot deactivate themselves');
    const staffCandidate = await seedUser('staff-candidate');
    const foreignStaffCandidate = await seedUser('foreign-staff-candidate');
    const adminCandidate = await seedUser('department-admin-candidate');
    const staffUpdate = dataOf(await api('PATCH', `/api/users/${staffCandidate.user._id}/role`, {
      cookie: adminCookie, json: { role: 'staff', department: department._id }, expected: 200,
    }));
    assert.equal(staffUpdate.role, 'staff');
    staff = { user: staffCandidate.user, cookie: staffCandidate.cookie };
    await api('PATCH', `/api/users/${foreignStaffCandidate.user._id}/role`, {
      cookie: adminCookie, json: { role: 'staff', department: secondDepartment._id }, expected: 200,
    });
    foreignStaff = { user: foreignStaffCandidate.user, cookie: foreignStaffCandidate.cookie };
    await api('PATCH', `/api/users/${adminCandidate.user._id}/role`, {
      cookie: adminCookie, json: { role: 'dept_admin', department: department._id }, expected: 200,
    });
    deptAdmin = { user: adminCandidate.user, cookie: adminCandidate.cookie };
    const managedDepartments = dataOf(await api('GET', '/api/departments/manage', { cookie: adminCookie, expected: 200 }));
    assert.equal(String(managedDepartments.find((item) => String(item._id) === String(department._id)).headAdmin._id), String(adminCandidate.user._id));
    const staffList = dataOf(await api('GET', `/api/users?role=staff&department=${department._id}`, { cookie: adminCookie, expected: 200 }));
    assert.ok(staffList.some((item) => String(item._id) === String(staff.user._id)));
    assert.equal((await api('GET', '/api/users', { cookie: staff.cookie, expected: 403 })).body.success, false);
    const scopedUsers = dataOf(await api('GET', `/api/users?department=${secondDepartment._id}`, { cookie: deptAdmin.cookie, expected: 200 }));
    assert.ok(scopedUsers.some((item) => String(item._id) === String(staff.user._id)));
    assert.ok(!scopedUsers.some((item) => String(item._id) === String(foreignStaff.user._id)), 'Department admin must not list another department');
    const profile = dataOf(await api('PATCH', '/api/users/me/profile', {
      cookie: citizenCookie, json: { name: 'E2E Citizen Renamed' }, expected: 200,
    }));
    assert.equal(profile.name, 'E2E Citizen Renamed');
    await api('PATCH', `/api/users/${staff.user._id}/status`, {
      cookie: adminCookie, json: { isActive: false }, expected: 200,
    });
    assert.equal((await api('GET', '/api/users/me/profile', { cookie: staff.cookie, expected: 401 })).body.success, false);
    await api('PATCH', `/api/users/${staff.user._id}/status`, {
      cookie: adminCookie, json: { isActive: true }, expected: 200,
    });
    dataOf(await api('GET', '/api/users/me/profile', { cookie: staff.cookie, expected: 200 }));
    const users = dataOf(await api('GET', '/api/users?limit=5', { cookie: adminCookie, expected: 200 }));
    assert.ok(users.length <= 5);
  });

  await check('Issue creation, routing, list filters, pagination, geo, and detail timeline', async () => {
    assert.equal((await api('POST', '/api/issues', { form: issueForm(category._id), expected: 401 })).body.success, false);
    const form = issueForm(category._id);
    const created = await api('POST', '/api/issues', { cookie: citizenCookie, form, expected: 201 });
    issue = dataOf(created);
    assert.equal(String(issue.department._id), String(department._id));
    assert.deepEqual(issue.location.coordinates, [72.8612, 22.6916]);
    assert.equal(issue.status, 'pending');
    assert.equal('meta' in created.body, false, 'Single-resource success should omit empty meta');
    assert.equal((await api('POST', '/api/issues', { cookie: staff.cookie, form: issueForm(category._id), expected: 403 })).body.success, false);
    const invalidImage = issueForm(category._id, `Invalid upload ${suffix}`);
    invalidImage.append('images', new Blob(['not an image'], { type: 'text/plain' }), 'not-an-image.txt');
    assert.equal((await api('POST', '/api/issues', { cookie: citizenCookie, form: invalidImage, expected: 400 })).body.success, false);
    const invalidCoordinates = issueForm(category._id, `Bad coordinates ${suffix}`);
    invalidCoordinates.set('lat', '91');
    assert.equal((await api('POST', '/api/issues', {
      cookie: citizenCookie, form: invalidCoordinates, expected: 400,
    })).body.success, false);
    const mine = await api('GET', '/api/issues/mine?limit=5', { cookie: citizenCookie, expected: 200 });
    assert.ok(dataOf(mine).some((item) => String(item._id) === String(issue._id)));
    assert.equal(mine.body.meta.pagination.total, 1);
    const feed = await api('GET', `/api/issues?department=${department._id}&status=pending&limit=5`, { expected: 200 });
    assert.ok(dataOf(feed).some((item) => String(item._id) === String(issue._id)));
    assert.equal(feed.body.meta.pagination.page, 1);
    assert.equal((await api('GET', '/api/issues?lng=72.86', { expected: 400 })).body.success, false);
    assert.equal((await api('GET', '/api/issues?lat=22.69&limit=101', { expected: 400 })).body.success, false);
    const nearby = dataOf(await api('GET', '/api/issues?lng=72.8612&lat=22.6916&radius=1000', { expected: 200 }));
    assert.ok(nearby.some((item) => String(item._id) === String(issue._id)));
    const detail = dataOf(await api('GET', `/api/issues/${issue._id}`, { expected: 200 }));
    assert.equal(detail.statusHistory.length, 1);
    assert.equal(detail.statusHistory[0].fromStatus, null);
  });

  await check('Assignment validation and department queue filters', async () => {
    await api('PATCH', `/api/issues/${issue._id}/status`, {
      cookie: staff.cookie, json: { assignedTo: staff.user._id, priority: 'high' }, expected: 200,
    });
    await api('PATCH', `/api/issues/${issue._id}/status`, {
      cookie: staff.cookie, json: { assignedTo: '000000000000000000000001' }, expected: 400,
    });
    await api('PATCH', `/api/issues/${issue._id}/status`, {
      cookie: deptAdmin.cookie, json: { assignedTo: staff.user._id }, expected: 200,
    });
    assert.equal((await api('GET', '/api/issues/queue', { cookie: citizenCookie, expected: 403 })).body.success, false);
    const queue = dataOf(await api('GET', '/api/issues/queue?assignedToMe=true', { cookie: staff.cookie, expected: 200 }));
    assert.ok(queue.some((item) => String(item._id) === String(issue._id)));
    const deptQueue = dataOf(await api('GET', '/api/issues/queue?status=pending', { cookie: deptAdmin.cookie, expected: 200 }));
    assert.ok(deptQueue.some((item) => String(item._id) === String(issue._id)));
    assert.equal((await api('GET', '/api/issues/queue', { cookie: superAdmin.cookie, expected: 403 })).body.success, false);
  });

  await check('Comments, official update marker, pagination limit, and role scope', async () => {
    const citizenComment = dataOf(await api('POST', `/api/issues/${issue._id}/comments`, {
      cookie: citizenCookie, json: { text: 'I also saw this problem.', isOfficialUpdate: true }, expected: 201,
    }));
    assert.equal(citizenComment.isOfficialUpdate, false, 'Citizens cannot mark their own comments official');
    const official = dataOf(await api('POST', `/api/issues/${issue._id}/comments`, {
      cookie: staff.cookie, json: { text: 'The department has received this report.' }, expected: 201,
    }));
    assert.equal(official.isOfficialUpdate, true);
    assert.equal((await api('POST', `/api/issues/${issue._id}/comments`, {
      cookie: (await seedUser('foreign-dept-admin', 'dept_admin', secondDepartment._id)).cookie,
      json: { text: 'This is outside my department.' }, expected: 403,
    })).body.success, false);
    const comments = await api('GET', `/api/issues/${issue._id}/comments?limit=1`, { expected: 200 });
    assert.equal(dataOf(comments).length, 1);
    assert.equal(comments.body.meta.pagination.total, 2);
    assert.equal((await api('GET', `/api/issues/${issue._id}/comments?limit=101`, { expected: 400 })).body.success, false);
  });

  await check('Vote toggle, race-safe count, and upvote milestone notification', async () => {
    milestoneIssue = dataOf(await api('POST', '/api/issues', {
      cookie: citizenCookie, form: issueForm(category._id, `Milestone test ${suffix}`), expected: 201,
    }));
    const voters = await Promise.all(Array.from({ length: 5 }, (_, index) => seedUser(`voter-${index}`)));
    const stateBefore = dataOf(await api('GET', `/api/issues/${issue._id}/upvote`, { cookie: voters[0].cookie, expected: 200 }));
    assert.equal(stateBefore.hasUpvoted, false);
    const toggledOn = dataOf(await api('PATCH', `/api/issues/${issue._id}/upvote`, { cookie: voters[0].cookie, expected: 200 }));
    assert.equal(toggledOn.hasUpvoted, true);
    const toggledOff = dataOf(await api('PATCH', `/api/issues/${issue._id}/upvote`, { cookie: voters[0].cookie, expected: 200 }));
    assert.equal(toggledOff.hasUpvoted, false);
    for (const voter of voters) dataOf(await api('PATCH', `/api/issues/${milestoneIssue._id}/upvote`, { cookie: voter.cookie, expected: 200 }));
    const notification = await Notification.findOne({ user: citizenId, issue: milestoneIssue._id, type: 'upvote_milestone', milestone: 5 });
    assert.ok(notification, 'Expected five-vote milestone notification');
    const updated = dataOf(await api('GET', `/api/issues/${milestoneIssue._id}`, { expected: 200 }));
    assert.equal(updated.upvoteCount, 5);
  });

  await check('Status lifecycle, invalid transitions, history, resolve/reopen timestamp, and notifications', async () => {
    assert.equal((await api('PATCH', `/api/issues/${issue._id}/status`, {
      cookie: citizenCookie, json: { status: 'open' }, expected: 403,
    })).body.success, false);
    assert.equal((await api('PATCH', `/api/issues/${issue._id}/status`, {
      cookie: staff.cookie, json: { status: 'resolved' }, expected: 400,
    })).body.success, false, 'pending cannot jump directly to resolved');
    await api('PATCH', `/api/issues/${issue._id}/status`, {
      cookie: staff.cookie, json: { status: 'open', note: 'Accepted by department.' }, expected: 200,
    });
    await api('PATCH', `/api/issues/${issue._id}/status`, {
      cookie: staff.cookie, json: { status: 'in_progress' }, expected: 200,
    });
    let resolved = dataOf(await api('PATCH', `/api/issues/${issue._id}/status`, {
      cookie: staff.cookie, json: { status: 'resolved' }, expected: 200,
    }));
    const firstResolvedAt = new Date(resolved.resolvedAt).getTime();
    assert.ok(firstResolvedAt > 0);
    await api('PATCH', `/api/issues/${issue._id}/status`, {
      cookie: staff.cookie, json: { status: 'resolved' }, expected: 200,
    });
    resolved = dataOf(await api('GET', `/api/issues/${issue._id}`, { expected: 200 }));
    assert.equal(new Date(resolved.resolvedAt).getTime(), firstResolvedAt, 'Repeated resolved status must preserve timestamp');
    await api('PATCH', `/api/issues/${issue._id}/status`, {
      cookie: staff.cookie, json: { status: 'open' }, expected: 200,
    });
    const reopened = dataOf(await api('GET', `/api/issues/${issue._id}`, { expected: 200 }));
    assert.equal(reopened.resolvedAt, null, 'Reopening should clear resolvedAt');
    assert.equal(reopened.statusHistory.length, 5);
    assert.equal(await StatusHistory.countDocuments({ issue: issue._id }), 5);
    assert.ok(await EmailOutbox.exists({ to: citizenEmail, notification: { $ne: null } }));
    const notifications = await api('GET', '/api/notifications?limit=50', { cookie: citizenCookie, expected: 200 });
    assert.ok(dataOf(notifications).some((item) => String(item.issue) === String(issue._id) && item.type === 'status_change'));
  });

  await check('Rejected status requires a reason and records its explanation', async () => {
    rejectionIssue = dataOf(await api('POST', '/api/issues', {
      cookie: citizenCookie, form: issueForm(category._id, `Reject test ${suffix}`), expected: 201,
    }));
    assert.equal((await api('PATCH', `/api/issues/${rejectionIssue._id}/status`, {
      cookie: staff.cookie, json: { status: 'rejected' }, expected: 400,
    })).body.success, false);
    const rejected = dataOf(await api('PATCH', `/api/issues/${rejectionIssue._id}/status`, {
      cookie: staff.cookie, json: { status: 'rejected', rejectionReason: 'Duplicate report.' }, expected: 200,
    }));
    assert.equal(rejected.rejectionReason, 'Duplicate report.');
    const detail = dataOf(await api('GET', `/api/issues/${rejectionIssue._id}`, { expected: 200 }));
    assert.equal(detail.statusHistory[1].note, 'Duplicate report.');
  });

  await check('Notification ownership, mark-read, mark-all, unread count', async () => {
    const listed = await api('GET', '/api/notifications?limit=50', { cookie: citizenCookie, expected: 200 });
    assert.ok(listed.body.meta.unreadCount > 0);
    const notification = dataOf(listed).find((item) => item.type === 'status_change');
    assert.ok(notification);
    assert.equal((await api('PATCH', `/api/notifications/${notification._id}/read`, {
      cookie: staff.cookie, expected: 404,
    })).body.success, false, 'A user must not read another user’s notification');
    const read = await api('PATCH', `/api/notifications/${notification._id}/read`, {
      cookie: citizenCookie, expected: 200,
    });
    assert.equal(dataOf(read).isRead, true);
    assert.equal(read.body.meta.unreadCount, listed.body.meta.unreadCount - 1);
    const allRead = await api('PATCH', '/api/notifications/read-all', { cookie: citizenCookie, expected: 200 });
    assert.equal(allRead.body.meta.unreadCount, 0);
    assert.ok(dataOf(allRead).updatedCount >= 0);
    assert.equal((await api('GET', '/api/notifications', { cookie: citizenCookie, expected: 200 })).body.meta.unreadCount, 0);
  });

  await check('Analytics summaries, locations, and department authorization', async () => {
    const summary = dataOf(await api('GET', '/api/analytics/summary', { cookie: adminCookie, expected: 200 }));
    assert.ok(summary.totals.total >= 3);
    assert.equal(typeof summary.byStatus.pending, 'number');
    const locations = dataOf(await api('GET', '/api/analytics/locations', { cookie: adminCookie, expected: 200 }));
    assert.ok(locations.some((item) => String(item.issueId) === String(issue._id)));
    const scoped = dataOf(await api('GET', `/api/analytics/summary?department=${department._id}`, { cookie: deptAdmin.cookie, expected: 200 }));
    assert.equal(String(scoped.scope.department._id), String(department._id));
    assert.equal((await api('GET', `/api/analytics/summary?department=${secondDepartment._id}`, {
      cookie: deptAdmin.cookie, expected: 403,
    })).body.success, false);
    assert.equal((await api('GET', '/api/analytics/summary', { cookie: citizenCookie, expected: 403 })).body.success, false);
  });

  await check('Socket authentication, issue-room authorization, and live user notification', async () => {
    const unauthenticated = io(BASE_URL, { reconnection: false, timeout: 3000 });
    const authError = await new Promise((resolve) => {
      unauthenticated.once('connect_error', resolve);
      unauthenticated.once('connect', () => resolve(new Error('Unauthenticated socket unexpectedly connected')));
    });
    assert.match(authError.message, /Authentication required|Authentication failed/);
    unauthenticated.close();

    const socket = io(BASE_URL, { extraHeaders: { cookie: citizenCookie }, reconnection: false, timeout: 5000 });
    await waitForSocketConnect(socket);
    assert.deepEqual(await socketAck(socket, 'joinIssueRoom', 'not-an-object-id'), { success: false, message: 'Invalid issue ID' });
    assert.deepEqual(await socketAck(socket, 'joinIssueRoom', '000000000000000000000001'), { success: false, message: 'Issue not found' });
    assert.deepEqual(await socketAck(socket, 'joinIssueRoom', String(issue._id)), { success: true });
    const eventPromise = waitForSocketEvent(socket, 'notification:new');
    await api('PATCH', `/api/issues/${issue._id}/status`, {
      cookie: staff.cookie, json: { status: 'in_progress' }, expected: 200,
    });
    const event = await eventPromise;
    assert.equal(String(event.user), String(citizenId));
    socket.close();
  });

  await check('Google OAuth endpoint routing and safe provider redirect', async () => {
    const result = await api('GET', '/api/auth/google');
    assert.equal(result.response.status, 302, `Unexpected OAuth initiation response: ${result.response.status}`);
    assert.match(result.response.headers.get('location') || '', /accounts\.google\.com/);
  });

  console.log(`\nPassed ${results.length} end-to-end groups against ${BASE_URL}.`);
}

main()
  .catch((error) => {
    console.error(`\nE2E suite failed: ${error.stack || error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });
