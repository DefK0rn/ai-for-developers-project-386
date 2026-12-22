import { listEventTypes, type EventType } from './client';
import { client } from './client/client.gen.ts';

client.setConfig({
  baseUrl: import.meta.env.VITE_API_BASE_URL || window.location.origin,
});

export { listEventTypes };
export type { EventType };
