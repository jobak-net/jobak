/**
 * Calls a route handler in-process, the way Next would: a real `Request`, and
 * the dynamic segments as a promise. The whole chain runs — withMiddlewares,
 * validation, the use case, the repository, the SQL.
 */
type RouteHandler = (
    request: Request,
    context: { params: Promise<Record<string, string | string[]>> },
) => Promise<Response>;

export interface CallOptions {
    method?: string;
    /** Path and query, e.g. "/api/v1/job-titles?q=engineer". */
    path?: string;
    body?: unknown;
    params?: Record<string, string>;
    headers?: Record<string, string>;
}

export async function call<T = unknown>(
    handler: RouteHandler,
    { method = "GET", path = "/", body, params = {}, headers = {} }: CallOptions = {},
): Promise<{ status: number; body: T }> {
    const init: RequestInit = { method, headers: { ...headers } };
    if (body !== undefined) {
        init.body = JSON.stringify(body);
        (init.headers as Record<string, string>)["content-type"] = "application/json";
    }
    const response = await handler(new Request(`http://localhost${path}`, init), { params: Promise.resolve(params) });
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : null) as T };
}
