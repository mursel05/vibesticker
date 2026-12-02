import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JobQueue, QueueFullError } from '../dist/common/job-queue.js';
import { RateLimiter } from '../dist/common/rate-limiter.js';

test('rate limiter allows up to the limit per key', () => {
  const limiter = new RateLimiter(2, 60_000);
  assert.equal(limiter.tryConsume('a'), true);
  assert.equal(limiter.tryConsume('a'), true);
  assert.equal(limiter.tryConsume('a'), false);
  assert.equal(limiter.tryConsume('b'), true);
  assert.ok(limiter.retryAfterSeconds('a') > 0);
});

test('job queue runs one job at a time and rejects when full', async () => {
  const queue = new JobQueue(1, 1);
  const order = [];
  let release;
  const first = queue.run(() => new Promise((resolve) => (release = () => resolve(order.push('first')))));
  const positions = [];
  const second = queue.run(async () => order.push('second'), (position) => positions.push(position));
  await assert.rejects(queue.run(async () => order.push('third')), QueueFullError);
  release();
  await Promise.all([first, second]);
  assert.deepEqual(order, ['first', 'second']);
  assert.deepEqual(positions, [1]);
});
