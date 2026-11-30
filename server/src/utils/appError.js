// An error with an HTTP status and one of our ERR_ codes (spec 10.2). Services throw it;
// the central error handler turns it into {"error": {"code", "message", "details"}}.
export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
