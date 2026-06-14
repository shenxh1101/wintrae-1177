import { Request, Response, NextFunction } from 'express';
import { errorResponse } from '../utils/response';
import { logger } from '../utils/logger';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly errorCode: string;
  public readonly details?: unknown;
  public readonly isOperational: boolean;

  constructor(
    statusCode: number,
    message: string,
    errorCode: string,
    details?: unknown,
    isOperational = true
  ) {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.details = details;
    this.isOperational = isOperational;

    Object.setPrototypeOf(this, new.target.prototype);
    Error.captureStackTrace(this);
  }
}

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  logger.error('请求处理错误', {
    method: req.method,
    url: req.url,
    ip: req.ip,
    error: {
      name: err.name,
      message: err.message,
      stack: err.stack,
    },
  });

  if (err instanceof AppError) {
    res.status(err.statusCode).json(
      errorResponse(err.statusCode, err.message, {
        errorCode: err.errorCode,
        details: err.details,
      })
    );
    return;
  }

  if (err.name === 'SyntaxError' && 'body' in err) {
    res.status(400).json(
      errorResponse(400, '请求体格式错误', {
        errorCode: 'INVALID_JSON',
      })
    );
    return;
  }

  res.status(500).json(
    errorResponse(500, '服务器内部错误', {
      errorCode: 'INTERNAL_SERVER_ERROR',
    })
  );
}

export function notFoundHandler(
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  res.status(404).json(
    errorResponse(404, '请求的资源不存在', {
      errorCode: 'NOT_FOUND',
      path: req.originalUrl,
      method: req.method,
    })
  );
}
