import {
  OpenAPIRegistry,
  OpenApiGeneratorV3,
  ResponseConfig,
  extendZodWithOpenApi,
} from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import {
  CreateProductSchema,
  ListProductsQuerySchema,
  UpdateProductSchema,
} from '../../components/products/api/product.validator';

extendZodWithOpenApi(z);

const registry = new OpenAPIRegistry();

const ProductResponseSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
  price: z.number(),
  sku: z.string(),
  category: z.string().nullable(),
  stockQuantity: z.number(),
  isActive: z.boolean(),
  version: z.number().int().positive(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  createdBy: z.string().nullable(),
  updatedBy: z.string().nullable(),
});

const ErrorResponseSchema = z.object({
  error: z.object({
    code: z.enum([
      'VALIDATION_ERROR',
      'NOT_FOUND',
      'DUPLICATE_SKU',
      'VERSION_CONFLICT',
      'INVALID_CURSOR',
      'DATABASE_ERROR',
      'INTERNAL_ERROR',
      'CACHE_ERROR',
    ]),
    message: z.string(),
    correlationId: z.string().optional(),
    timestamp: z.string().datetime(),
    details: z
      .object({
        expectedVersion: z.number().int().positive(),
        providedVersion: z.number().int().positive(),
      })
      .optional()
      .describe('Present when code is VERSION_CONFLICT'),
  }),
});

registry.register('Product', ProductResponseSchema);
registry.register('ErrorResponse', ErrorResponseSchema);

const errorResponse = (description: string): ResponseConfig => ({
  description,
  content: { 'application/json': { schema: ErrorResponseSchema } },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/products',
  summary: 'Create a product',
  request: { body: { content: { 'application/json': { schema: CreateProductSchema } } } },
  responses: {
    201: {
      description: 'Product created',
      content: { 'application/json': { schema: ProductResponseSchema } },
    },
    400: errorResponse('Validation error'),
    409: errorResponse('Duplicate SKU among active products'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/products',
  summary: 'List products',
  request: { query: ListProductsQuerySchema },
  responses: {
    200: {
      description: 'Paginated products',
      content: {
        'application/json': {
          schema: z.object({
            data: z.array(ProductResponseSchema),
            pagination: z.object({
              limit: z.number(),
              nextCursor: z.string().nullable(),
              hasNext: z.boolean(),
            }),
          }),
        },
      },
    },
    400: errorResponse('Validation error or invalid pagination cursor'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/products/{id}',
  summary: 'Get product by ID',
  request: { params: z.object({ id: z.string().uuid() }) },
  responses: {
    200: {
      description: 'Product details',
      content: { 'application/json': { schema: ProductResponseSchema } },
    },
    400: errorResponse('Validation error'),
    404: errorResponse('Product not found'),
  },
});

registry.registerPath({
  method: 'patch',
  path: '/api/v1/products/{id}',
  summary: 'Partially update a product',
  request: {
    params: z.object({ id: z.string().uuid() }),
    body: { content: { 'application/json': { schema: UpdateProductSchema } } },
  },
  responses: {
    200: {
      description: 'Updated product',
      content: { 'application/json': { schema: ProductResponseSchema } },
    },
    400: errorResponse('Validation error'),
    404: errorResponse('Product not found'),
    409: errorResponse('Version conflict or duplicate SKU among active products'),
  },
});

registry.registerPath({
  method: 'put',
  path: '/api/v1/products/{id}',
  summary: 'Fully update a product',
  request: {
    params: z.object({ id: z.string().uuid() }),
    body: { content: { 'application/json': { schema: UpdateProductSchema } } },
  },
  responses: {
    200: {
      description: 'Updated product',
      content: { 'application/json': { schema: ProductResponseSchema } },
    },
    400: errorResponse('Validation error'),
    404: errorResponse('Product not found'),
    409: errorResponse('Version conflict or duplicate SKU among active products'),
  },
});

registry.registerPath({
  method: 'delete',
  path: '/api/v1/products/{id}',
  summary: 'Soft delete a product',
  request: { params: z.object({ id: z.string().uuid() }) },
  responses: {
    204: { description: 'Deleted' },
    400: errorResponse('Validation error'),
    404: errorResponse('Product not found'),
  },
});

export function generateOpenApiDocument(): ReturnType<OpenApiGeneratorV3['generateDocument']> {
  const generator = new OpenApiGeneratorV3(registry.definitions);
  return generator.generateDocument({
    openapi: '3.0.0',
    info: {
      title: 'Product CRUD API',
      version: '1.0.0',
      description: 'REST API for product management',
    },
    servers: [{ url: 'http://localhost:3000', description: 'Local development' }],
  });
}
