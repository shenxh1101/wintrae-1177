import { Request, Response, NextFunction } from 'express';
import { errorResponse } from '../utils/response';
import { AppError } from './errorHandler';

export type ValidationRule = {
  required?: boolean;
  type?: 'string' | 'number' | 'boolean' | 'array' | 'object';
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: RegExp;
  enum?: string[];
  custom?: (value: unknown) => string | null;
};

export type ValidationSchema = {
  body?: Record<string, ValidationRule>;
  params?: Record<string, ValidationRule>;
  query?: Record<string, ValidationRule>;
};

type ValidationError = {
  field: string;
  location: 'body' | 'params' | 'query';
  message: string;
};

function getValue(
  req: Request,
  location: 'body' | 'params' | 'query',
  field: string
): unknown {
  switch (location) {
    case 'body':
      return req.body[field];
    case 'params':
      return req.params[field];
    case 'query':
      return req.query[field];
  }
}

function getType(value: unknown): string {
  if (value === null || value === undefined) {
    return 'undefined';
  }
  if (Array.isArray(value)) {
    return 'array';
  }
  return typeof value;
}

function validateField(
  value: unknown,
  field: string,
  rule: ValidationRule,
  location: 'body' | 'params' | 'query'
): string | null {
  const isPresent = value !== undefined && value !== null && value !== '';

  if (rule.required && !isPresent) {
    return `${field} 是必填项`;
  }

  if (!isPresent) {
    return null;
  }

  if (rule.type) {
    const actualType = getType(value);
    if (actualType !== rule.type) {
      return `${field} 必须是 ${rule.type} 类型`;
    }
  }

  if (rule.type === 'string') {
    const strValue = value as string;
    if (rule.minLength !== undefined && strValue.length < rule.minLength) {
      return `${field} 长度不能少于 ${rule.minLength} 个字符`;
    }
    if (rule.maxLength !== undefined && strValue.length > rule.maxLength) {
      return `${field} 长度不能超过 ${rule.maxLength} 个字符`;
    }
  }

  if (rule.type === 'number') {
    const numValue = value as number;
    if (rule.min !== undefined && numValue < rule.min) {
      return `${field} 不能小于 ${rule.min}`;
    }
    if (rule.max !== undefined && numValue > rule.max) {
      return `${field} 不能大于 ${rule.max}`;
    }
  }

  if (rule.pattern && typeof value === 'string') {
    if (!rule.pattern.test(value)) {
      return `${field} 格式不正确`;
    }
  }

  if (rule.enum && typeof value === 'string') {
    if (!rule.enum.includes(value)) {
      return `${field} 必须是以下值之一: ${rule.enum.join(', ')}`;
    }
  }

  if (rule.custom) {
    const customError = rule.custom(value);
    if (customError) {
      return customError;
    }
  }

  return null;
}

export function validateRequest(schema: ValidationSchema) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const errors: ValidationError[] = [];

    const locations: Array<'body' | 'params' | 'query'> = ['body', 'params', 'query'];

    for (const location of locations) {
      const rules = schema[location];
      if (!rules) continue;

      for (const [field, rule] of Object.entries(rules)) {
        const value = getValue(req, location, field);
        const error = validateField(value, field, rule, location);
        if (error) {
          errors.push({ field, location, message: error });
        }
      }
    }

    if (errors.length > 0) {
      throw new AppError(400, '请求参数验证失败', 'VALIDATION_ERROR', errors);
    }

    next();
  };
}
