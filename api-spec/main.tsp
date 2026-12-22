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
