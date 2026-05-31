import { Request, Response } from 'express';
import { z } from 'zod';
import { validateRequest } from '../../../src/libraries/middleware/validation.middleware';

describe('validateRequest', () => {
  const next = jest.fn();
  const res = {} as Response;

  beforeEach(() => {
    next.mockClear();
  });

  it('when validating body should parse and replace req.body', () => {
    const schema = z.object({ name: z.string() });
    const middleware = validateRequest(schema, 'body');
    const req = { body: { name: 'Widget' } } as Request;

    middleware(req, res, next);

    expect(req.body).toEqual({ name: 'Widget' });
    expect(next).toHaveBeenCalledWith();
  });

  it('when validating query should parse and replace req.query', () => {
    const schema = z.object({ page: z.coerce.number().default(1) });
    const middleware = validateRequest(schema, 'query');
    const req = { query: { page: '2' } } as unknown as Request;

    middleware(req, res, next);

    expect(req.query).toEqual({ page: 2 });
    expect(next).toHaveBeenCalledWith();
  });

  it('when validating params should parse and replace req.params', () => {
    const schema = z.object({ id: z.string().uuid() });
    const middleware = validateRequest(schema, 'params');
    const req = {
      params: { id: '11111111-1111-1111-1111-111111111111' },
    } as unknown as Request;

    middleware(req, res, next);

    expect(req.params).toEqual({ id: '11111111-1111-1111-1111-111111111111' });
    expect(next).toHaveBeenCalledWith();
  });

  it('when default part is body should validate body', () => {
    const schema = z.object({ sku: z.string() });
    const middleware = validateRequest(schema);
    const req = { body: { sku: 'ABC-123' } } as Request;

    middleware(req, res, next);

    expect(req.body).toEqual({ sku: 'ABC-123' });
    expect(next).toHaveBeenCalledWith();
  });

  it('when validation fails should throw ZodError', () => {
    const schema = z.object({ name: z.string().min(1) });
    const middleware = validateRequest(schema, 'body');
    const req = { body: { name: '' } } as Request;

    expect(() => middleware(req, res, next)).toThrow(z.ZodError);
    expect(next).not.toHaveBeenCalled();
  });
});
