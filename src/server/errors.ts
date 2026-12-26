export type ErrorCode = "unauthenticated" | "forbidden" | "not_found" | "invalid" | "unavailable";

const statuses: Record<ErrorCode, number> = {
  unauthenticated: 401, forbidden: 403, not_found: 404, invalid: 400, unavailable: 503,
};

export class AppError extends Error {
  constructor(public readonly code: ErrorCode, message: string) {
    super(message);
    this.name = "AppError";
  }
}

/** Wraps an API handler so expected errors are clear and unexpected ones stay private. */
export function handler<Args extends unknown[]>(run: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await run(...args);
    } catch (error) {
      if (error instanceof AppError) {
        return Response.json(
          { error: { code: error.code, message: error.message } },
          { status: statuses[error.code] },
        );
      }
      console.error(error);
      return Response.json(
        { error: { code: "internal", message: "Something went wrong. Please try again." } },
        { status: 500 },
      );
    }
  };
}
