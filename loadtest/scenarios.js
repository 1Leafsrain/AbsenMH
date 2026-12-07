// Mixed-feature load against the API of the throwaway `school_load` database (see seed.sql).
// Run only against a local or dedicated test environment. Never against production, a tunnel or a third party.
//
//   k6 run -e PROFILE=smoke  loadtest/scenarios.js
//   k6 run -e PROFILE=load   -e PEAK=1000 loadtest/scenarios.js   (PEAK = users active at the same moment)
//   k6 run -e PROFILE=stress -e PEAK=10000 loadtest/scenarios.js
//
// Sessions are created by seed.sql with known tokens, so the run starts without thousands of password
// checks. Sign-in itself is measured by the separate `login` scenario (PROFILE=login).
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

// One or more API addresses, comma separated: several processes behind a load balancer are modelled by spreading users over them.
const BASES = (__ENV.BASES || __ENV.BASE || 'http://127.0.0.1:3002/v1').split(',');
const base = () => BASES[__VU % BASES.length];
const ORIGIN = __ENV.ORIGIN || 'http://localhost:3000';
const PROFILE = __ENV.PROFILE || 'smoke';
const PEAK = Number(__ENV.PEAK || 1000);
const STUDENTS = 10000;
const GUARDIANS = 3000;
const TEACHERS = 300;

const writes = new Counter('write_requests');
const rollTime = new Trend('roll_call_save_ms', true);
// Which status codes (0 = no answer within the timeout) the failures were.
const answers = new Counter('answers');

// Think time between actions of one person, in seconds.
const think = () => 3 + Math.random() * 9;
const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

// Every virtual user gets its own client address, as real users would behind the reverse proxy.
const address = () => `10.${(__VU >> 16) & 255}.${(__VU >> 8) & 255}.${__VU & 255}`;
const headers = (token, extra = {}) => ({
  headers: { Cookie: `sid=${token}`, 'X-Forwarded-For': address(), Origin: ORIGIN, 'Content-Type': 'application/json', ...extra },
});
const read = (path, token, name) => http.get(`${base()}${path}`, { ...headers(token), tags: { name: `GET ${name || path}`, kind: 'read' } });
const write = (method, path, token, body, name) => {
  writes.add(1);
  return http.request(method, `${base()}${path}`, JSON.stringify(body), { ...headers(token), tags: { name: `${method} ${name || path}`, kind: 'write' } });
};
const ok = (response, label, accepted = [200]) => {
  answers.add(1, { status: String(response.status) });
  return check(response, { [`${label} ok`]: (r) => accepted.includes(r.status) });
};

const ramp = (target, rampUp, hold) => ({
  executor: 'ramping-vus',
  startVUs: 0,
  stages: [
    { duration: rampUp, target },
    { duration: hold, target },
    { duration: '20s', target: 0 },
  ],
  gracefulRampDown: '15s',
});

const profiles = {
  smoke: { rampUp: '5s', hold: '20s', peak: 10 },
  load: { rampUp: '2m', hold: '5m', peak: PEAK },
  stress: { rampUp: '5m', hold: '3m', peak: PEAK },
  // A short plateau, to find where a given number of simultaneous users stops being comfortable.
  step: { rampUp: '30s', hold: '90s', peak: PEAK },
};
const chosen = profiles[PROFILE];
// Each kind of person gets its share of the peak.
const share = (fraction) => Math.max(1, Math.round(chosen.peak * fraction));

export const options =
  PROFILE === 'login'
    ? {
        scenarios: {
          login: { executor: 'constant-arrival-rate', rate: Number(__ENV.RATE || 20), timeUnit: '1s', duration: '30s', preAllocatedVUs: 100, maxVUs: 400, exec: 'signIn' },
        },
        thresholds: { 'http_req_duration{kind:login}': ['p(95)<2000'], http_req_failed: ['rate<0.01'] },
        summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
      }
    : {
        scenarios: {
          students: { ...ramp(share(0.7), chosen.rampUp, chosen.hold), exec: 'student' },
          guardians: { ...ramp(share(0.2), chosen.rampUp, chosen.hold), exec: 'guardian' },
          teachers: { ...ramp(share(0.09), chosen.rampUp, chosen.hold), exec: 'teacher' },
          admins: { ...ramp(share(0.01), chosen.rampUp, chosen.hold), exec: 'admin' },
        },
        thresholds: {
          // Starting proposals from the performance skill; the team has not agreed them yet.
          'http_req_duration{kind:read}': ['p(95)<500'],
          'http_req_duration{kind:write}': ['p(95)<1000'],
          http_req_failed: ['rate<0.01'],
          // Never fail a run; they only make k6 report how many answers had each status.
          'answers{status:0}': ['count>=0'],
          'answers{status:401}': ['count>=0'],
          'answers{status:429}': ['count>=0'],
          'answers{status:500}': ['count>=0'],
          'answers{status:502}': ['count>=0'],
          'answers{status:503}': ['count>=0'],
          'answers{status:200}': ['count>=0'],
        },
        summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
      };

export function setup() {
  if (PROFILE === 'login') return {};
  const menu = http.get(`${base()}/canteen-items`, headers('ld-student-1')).json('data') || [];
  return { items: menu.filter((item) => item.stock === null).map((item) => item.id) };
}

const personToken = (kind, count) => `ld-${kind}-${((__VU - 1) % count) + 1}`;

export function student(data) {
  const token = personToken('student', STUDENTS);
  // Opening the app.
  ok(read('/auth/me', token), 'me');
  ok(read('/attendance/summary', token), 'summary');
  ok(read('/notifications', token), 'notifications');
  ok(read('/announcements', token), 'announcements');
  sleep(think());
  const pick = Math.random();
  if (pick < 0.3) ok(read('/grades/mine', token), 'grades');
  else if (pick < 0.5) ok(read('/exams', token), 'exams');
  else if (pick < 0.7) ok(read('/canteen-items', token), 'menu');
  else if (pick < 0.85) ok(read('/canteen-orders', token), 'orders');
  else if (pick < 0.95 && data.items.length) {
    const item = data.items[Math.floor(Math.random() * data.items.length)];
    // The order limit (3 waiting orders) answers 409 once reached; that is the application working.
    ok(write('POST', '/canteen-orders', token, { items: [{ itemId: item, quantity: 1 }] }, '/canteen-orders'), 'order', [201, 409]);
  } else {
    const day = new Date(Date.now() + (1 + Math.floor(Math.random() * 25)) * 86_400_000).toISOString().slice(0, 10);
    const student = read('/leave-requests/students', token).json('data');
    if (student && student[0]) {
      const body = { studentId: student[0].id, kind: 'SICK', startDate: day, endDate: day, reason: 'Uji beban.' };
      ok(write('POST', '/leave-requests', token, body, '/leave-requests'), 'leave', [201, 409]);
    }
  }
  sleep(think());
}

export function guardian() {
  const token = personToken('guardian', GUARDIANS);
  ok(read('/attendance/summary', token), 'summary');
  ok(read('/notifications', token), 'notifications');
  sleep(think());
  ok(read('/grades/mine', token), 'grades');
  ok(read('/leave-requests', token), 'leaves');
  sleep(think());
}

export function teacher() {
  const token = personToken('teacher', TEACHERS);
  const classes = read('/attendance/classes', token);
  ok(classes, 'classes');
  const first = classes.json('data.classes.0');
  if (!first) return sleep(think());
  const roll = read(`/attendance/roll?classId=${first.id}&date=${today()}`, token, '/attendance/roll');
  ok(roll, 'roll');
  sleep(think());
  const students = roll.json('data.students') || [];
  if (students.length) {
    // Most of the class present, a few late or absent: what a morning roll call looks like.
    const entries = students.map((row) => ({ studentId: row.studentId, status: Math.random() < 0.9 ? 'PRESENT' : Math.random() < 0.5 ? 'LATE' : 'ABSENT' }));
    const saved = write('PUT', '/attendance/roll', token, { classId: first.id, date: today(), entries }, '/attendance/roll');
    rollTime.add(saved.timings.duration);
    ok(saved, 'save roll');
  }
  if (Math.random() < 0.3) ok(read(`/grades/leger?classId=${first.id}&semester=1`, token, '/grades/leger'), 'leger');
  sleep(think());
}

export function admin() {
  const token = 'ld-admin-1';
  ok(read('/students?limit=50', token, '/students'), 'students');
  ok(read('/attendance/summary', token), 'summary');
  ok(read('/classes', token), 'classes');
  ok(read('/leave-requests?status=PENDING', token, '/leave-requests'), 'pending leave');
  sleep(think());
}

// Password sign-in at a fixed arrival rate, to find out how many people can sign in per second.
export function signIn() {
  const n = 1 + Math.floor(Math.random() * STUDENTS);
  const response = http.post(`${base()}/auth/login`, JSON.stringify({ email: `siswa${n}@load.test`, password: __ENV.LOAD_PASSWORD }), {
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'X-Forwarded-For': `10.${(n >> 8) & 255}.${n & 255}.1` },
    tags: { name: 'POST /auth/login', kind: 'login' },
  });
  check(response, { 'sign-in ok': (r) => r.status === 200 });
}
