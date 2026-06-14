export interface SuccessResponse<T> {
  success: true;
  code: number;
  message: string;
  data: T;
  timestamp: string;
}

export interface ErrorResponse {
  success: false;
  code: number;
  message: string;
  details?: unknown;
  timestamp: string;
}

export type ApiResponse<T> = SuccessResponse<T> | ErrorResponse;

export function successResponse<T>(data: T, message = '操作成功'): SuccessResponse<T> {
  return {
    success: true,
    code: 200,
    message,
    data,
    timestamp: new Date().toISOString(),
  };
}

export function errorResponse(
  code: number,
  message: string,
  details?: unknown
): ErrorResponse {
  return {
    success: false,
    code,
    message,
    details,
    timestamp: new Date().toISOString(),
  };
}
