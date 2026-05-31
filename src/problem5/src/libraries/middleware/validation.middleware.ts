import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';

type RequestPart = 'body' | 'query' | 'params';

export function validateRequest(schema: ZodSchema, part: RequestPart = 'body') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    switch (part) {
      case 'body':
        req.body = schema.parse(req.body);
        break;
      case 'query':
        req.query = schema.parse(req.query) as Request['query'];
        break;
      case 'params':
        req.params = schema.parse(req.params);
        break;
    }
    next();
  };
}
