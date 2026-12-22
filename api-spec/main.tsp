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

@route("/api/health")
@get
op getHealth(): HealthResponse;
