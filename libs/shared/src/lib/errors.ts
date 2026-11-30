/**
 * Shape of every error body the API returns. `code` is a stable,
 * machine-readable identifier; `message` is for humans.
 */
export interface ApiErrorBody {
  statusCode: number;
  code: string;
  message: string;
  /** Present on validation failures: one entry per invalid field. */
  details?: string[];
}
