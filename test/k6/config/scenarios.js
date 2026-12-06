import { environment } from './environment.js';

export const closedScenario = {
  closedModel: {
    executor: 'ramping-vus',
    exec: 'closedModel',
    startVUs: 0,
    stages: [
      { duration: '30s', target: environment.vus },
      { duration: '150s', target: environment.vus },
      { duration: '30s', target: 0 },
    ],
    gracefulRampDown: '10s',
  },
};

export const openScenario = {
  openModel: {
    executor: 'constant-arrival-rate',
    exec: 'openModel',
    rate: environment.rate,
    timeUnit: '1s',
    duration: '120s',
    preAllocatedVUs: Math.min(environment.vus, 10),
    maxVUs: Math.max(environment.vus * 3, 30),
  },
};

export function getScenarios(profile) {
  if (profile === 'closed') return closedScenario;
  if (profile === 'open') return openScenario;
  const sequentialClosed = {};
  const sequentialOpen = {};
  Object.keys(closedScenario.closedModel).forEach((key) => {
    sequentialClosed[key] = closedScenario.closedModel[key];
  });
  Object.keys(openScenario.openModel).forEach((key) => {
    sequentialOpen[key] = openScenario.openModel[key];
  });
  sequentialClosed.startTime = '0s';
  sequentialOpen.startTime = '220s';
  return {
    closedModel: sequentialClosed,
    openModel: sequentialOpen,
  };
}

