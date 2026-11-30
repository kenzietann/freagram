export type DependencyStatus = 'up' | 'down';

export interface LivenessResponse {
  status: 'ok';
}

export interface HealthResponse {
  status: 'ok' | 'error';
  service: 'api' | 'renderer';
  uptimeSeconds: number;
  checks: Record<string, DependencyStatus>;
}
