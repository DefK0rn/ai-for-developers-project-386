export {
  cancelBooking,
  createBooking,
  createEventType,
  deleteEventType,
  getEventType,
  getEventTypeSlots,
  getOwnerConfig,
  listBookings,
  listEventTypes,
  updateEventType,
} from './client';
export type {
  AdminBooking,
  Booking,
  BookingStatus,
  EventType,
  EventTypeSlots,
  OwnerConfig,
  Slot,
  SlotDay,
} from './client';
import { client } from './client/client.gen.ts';

client.setConfig({
  baseUrl: import.meta.env.VITE_API_BASE_URL || window.location.origin,
});
