import { authorizeApiRequest, authorizedApiError } from "@/lib/server/authorize-api";
import { parseAdminJson, requestAdmin, requireAdminId } from "@/lib/server/admin-request";
import { jsonResponse } from "@/lib/server/http";
import { isResourceId } from "@/lib/upload-validation";

type Source = { id: string; name: string; owned: boolean };

function validList(data: unknown): data is Source[] {
  return Array.isArray(data) && data.every(item =>
    item && isResourceId(item.id) && typeof item.name === "string" &&
    typeof item.owned === "boolean");
}

export async function GET(request: Request) {
  try {
    const { token } = await authorizeApiRequest(request, "run_analysis");
    const sources = await requestAdmin("/api/v1/sources", { token, validate: validList });
    return jsonResponse(sources.map(({ id, name, owned }) => ({ id, name, owned })));
  } catch (error) {
    return authorizedApiError(error);
  }
}

async function change(request: Request) {
  try {
    const { token } = await authorizeApiRequest(request, "manage_resources");
    const params = new URL(request.url).searchParams;
    const method = request.method === "PUT" ? "PUT" : request.method === "DELETE" ? "DELETE" : "POST";
    const suffix = method === "POST" ? (params.has("test") ? "/test" : "")
      : "/" + requireAdminId(params.get("id"));
    const body = method === "DELETE" ? undefined : await parseAdminJson(request,
      (value): value is object => !!value && typeof value === "object" && !Array.isArray(value));
    await requestAdmin("/api/v1/sources" + suffix, {
      token, method, body,
      validate: (value): value is { ok: true } =>
        !!value && typeof value === "object" && "ok" in value && value.ok === true,
    });
    return jsonResponse({ ok: true });
  } catch (error) {
    return authorizedApiError(error);
  }
}

export { change as POST, change as PUT, change as DELETE };
