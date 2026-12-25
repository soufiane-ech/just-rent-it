import type { Instrumentation } from "next";

/**
 * Structured logging of uncaught server errors (Server Components, Route Handlers, Server Actions,
 * proxy). Only the path is logged: query strings may carry tokens (password reset, verification)
 * and are dropped. Error messages are truncated; no request bodies or headers are logged.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const err = error as Error & { digest?: string };
  const path = (request.path ?? "").split("?")[0];
  console.error(
    JSON.stringify({
      ts: new Date().toISOString(),
      level: "error",
      event: "request.unhandled_error",
      method: request.method,
      path,
      routePath: context.routePath,
      routeType: context.routeType,
      digest: err.digest,
      name: err.name,
      message: String(err.message ?? "").slice(0, 300),
    }),
  );
};
