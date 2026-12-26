export class ApiError extends Error {
  constructor(status, message, details = undefined, code = undefined) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.code = code;
  }
}

export const notFound = (message = 'Record not found.') => new ApiError(404, message);
export const conflict = (message) => new ApiError(409, message);
export const forbidden = (message = 'You do not have permission to perform this action.') =>
  new ApiError(403, message);
