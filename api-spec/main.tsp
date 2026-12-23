import "@typespec/http";
import "@typespec/rest";
import "@typespec/openapi3";

using TypeSpec.Http;
using TypeSpec.Rest;

@service(#{ title: "Календарь звонков API" })
namespace CalendarApi;

model HealthResponse {
  status: string;
}

model EventType {
  id: int32;
  name: string;
  description: string;
  durationMinutes: int32;
}

model CreateEventTypeRequest {
  name: string;
  description?: string;
  durationMinutes: int32;
}

model UpdateEventTypeRequest {
  name?: string;
  description?: string;
  durationMinutes?: int32;
}

model Slot {
  startAt: string;
  endAt: string;
}

model SlotDay {
  date: string;
  slots: Slot[];
}

model BookingWindow {
  from: string;
  to: string;
}

model EventTypeSlots {
  eventTypeId: int32;
  timezone: string;
  window: BookingWindow;
  days: SlotDay[];
}

model CreateBookingRequest {
  eventTypeId: int32;
  startAt: string;
  guestName: string;
  guestContact: string;
}

model Booking {
  id: int32;
  eventTypeId: int32;
  startAt: string;
  endAt: string;
}

enum BookingStatus {
  active,
  cancelled,
}

model AdminBooking {
  id: int32;
  eventTypeId: int32;
  eventTypeName: string;
  startAt: string;
  endAt: string;
  guestName: string;
  guestContact: string;
  status: BookingStatus;
}

model OwnerConfig {
  timezone: string;
  workingHours: string;
}

model ErrorDetail {
  field: string;
  message: string;
}

model ErrorBody {
  code: string;
  message: string;
  details?: ErrorDetail[];
}

model ErrorResponse {
  error: ErrorBody;
}

@route("/api/health")
@get
op getHealth(): HealthResponse;

@route("/api/event-types")
@get
op listEventTypes(): {
  @statusCode statusCode: 200;
  @body body: EventType[];
} | {
  @statusCode statusCode: 500;
  @body body: ErrorResponse;
};

@route("/api/event-types/{id}")
@get
op getEventType(
  @path id: int32,
): {
  @statusCode statusCode: 200;
  @body body: EventType;
} | {
  @statusCode statusCode: 404;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 500;
  @body body: ErrorResponse;
};

@route("/api/event-types/{id}/slots")
@get
op getEventTypeSlots(
  @path id: int32,
): {
  @statusCode statusCode: 200;
  @body body: EventTypeSlots;
} | {
  @statusCode statusCode: 404;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 500;
  @body body: ErrorResponse;
};

@route("/api/event-types")
@post
op createEventType(
  @header("X-Owner-Token") ownerToken: string,
  @body body: CreateEventTypeRequest,
): {
  @statusCode statusCode: 201;
  @body body: EventType;
} | {
  @statusCode statusCode: 400;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 401;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 409;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 422;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 500;
  @body body: ErrorResponse;
};

@route("/api/event-types/{id}")
@patch
op updateEventType(
  @path id: int32,
  @header("X-Owner-Token") ownerToken: string,
  @body body: UpdateEventTypeRequest,
): {
  @statusCode statusCode: 200;
  @body body: EventType;
} | {
  @statusCode statusCode: 400;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 401;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 404;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 409;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 422;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 500;
  @body body: ErrorResponse;
};

@route("/api/event-types/{id}")
@delete
op deleteEventType(
  @path id: int32,
  @header("X-Owner-Token") ownerToken: string,
): {
  @statusCode statusCode: 204;
} | {
  @statusCode statusCode: 401;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 404;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 409;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 500;
  @body body: ErrorResponse;
};

@route("/api/bookings")
@post
op createBooking(
  @body body: CreateBookingRequest,
): {
  @statusCode statusCode: 201;
  @body body: Booking;
} | {
  @statusCode statusCode: 400;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 404;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 409;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 422;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 500;
  @body body: ErrorResponse;
};

@route("/api/bookings")
@get
op listBookings(
  @header("X-Owner-Token") ownerToken: string,
  @query includeCancelled?: boolean,
): {
  @statusCode statusCode: 200;
  @body body: AdminBooking[];
} | {
  @statusCode statusCode: 400;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 401;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 500;
  @body body: ErrorResponse;
};

@route("/api/bookings/{id}")
@delete
op cancelBooking(
  @path id: int32,
  @header("X-Owner-Token") ownerToken: string,
): {
  @statusCode statusCode: 204;
} | {
  @statusCode statusCode: 401;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 404;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 500;
  @body body: ErrorResponse;
};

@route("/api/owner-config")
@get
op getOwnerConfig(
  @header("X-Owner-Token") ownerToken: string,
): {
  @statusCode statusCode: 200;
  @body body: OwnerConfig;
} | {
  @statusCode statusCode: 401;
  @body body: ErrorResponse;
} | {
  @statusCode statusCode: 500;
  @body body: ErrorResponse;
};
