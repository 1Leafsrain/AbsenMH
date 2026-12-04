---
name: performance-load-testing
description: "Performance planning and load testing for the 10,000 student target. Use when defining workload models or SLOs, writing or running k6 scenarios, investigating slowness, or before making any capacity claim."
---

# Performance and load testing

Use `k6` for script mechanics and `supabase-postgres-best-practices` for query tuning.

## Claims

Never state that the platform supports 10,000 students until a load test shows it. Every result records: date, commit, environment and instance sizes, data volume, scenario, duration, p50/p95/p99, error rate, and bottlenecks. Store reports in `docs/architecture/performance/`.

## Workload model first

10,000 enrolled students is not 10,000 concurrent users. Confirm with the team: number of schools, largest school, staff and guardian accounts, arrival window, peak activities (morning attendance taps, grade publication, billing due dates, exam result views), data growth per year.

Illustration only, not a requirement: 10,000 taps spread over 30 minutes averages about 5.6 per second; real peaks cluster much higher. Measure or agree the peak factor.

## SLOs

Agree them before testing, per journey. Starting proposals to discuss: read p95 under 500 ms, write p95 under 1 s, error rate under 1%. Encode agreed values as k6 thresholds.

## Method

1. Seed realistic synthetic volume, including several years of attendance, with skew between large and small schools.
2. Run smoke, then average, stress, spike and soak.
3. Use arrival-rate executors for peaks so slowness does not hide load.
4. Watch the database (slow queries, connections, locks), the API, worker lag and outbox backlog.
5. Fix the measured bottleneck; rerun the same scenario.

## Safety

Only run load against local or dedicated test environments you own. Never production, shared services or third parties without explicit approval. Check provider terms and cost before large or cloud runs.
