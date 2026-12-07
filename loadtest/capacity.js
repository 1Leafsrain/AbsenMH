// How many requests per second one endpoint sustains, with a fixed number of virtual users and no think time.
// Used to find which endpoint or resource saturates first. Same safety rules as scenarios.js.
//
//   k6 run -e URL_PATH=/canteen-items -e VUS=50 -e TOKEN=ld-student-1 loadtest/capacity.js
import http from 'k6/http';
import { check } from 'k6';

const BASE = __ENV.BASE || 'http://127.0.0.1:3002/v1';

export const options = {
  vus: Number(__ENV.VUS || 50),
  duration: __ENV.DURATION || '20s',
  summaryTrendStats: ['avg', 'med', 'p(95)', 'p(99)', 'max'],
};

export default function () {
  const n = 1 + (__VU % 5000);
  const token = (__ENV.TOKEN || 'ld-student-{n}').replace('{n}', String(n));
  const response = http.get(`${BASE}${__ENV.URL_PATH}`, {
    headers: { Cookie: `sid=${token}`, 'X-Forwarded-For': `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` },
  });
  check(response, { ok: (r) => r.status === 200 });
}
