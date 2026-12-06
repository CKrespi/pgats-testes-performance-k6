import { sleep } from 'k6';

export function sleepBetween(minSeconds, maxSeconds) {
  const milliseconds = minSeconds * 1000 + Math.random() * (maxSeconds - minSeconds) * 1000;
  sleep(milliseconds / 1000);
}

