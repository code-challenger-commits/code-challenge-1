import { z } from 'zod';

export const CreateProductSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  price: z.number().positive(),
  sku: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[A-Za-z0-9-]+$/),
  category: z.string().min(1).max(100).optional(),
  stockQuantity: z.number().int().nonnegative().optional(),
  createdBy: z.string().max(255).optional(),
});

export const UpdateProductSchema = z
  .object({
    version: z.number().int().positive(),
    name: z.string().min(1).max(255).optional(),
    description: z.string().nullable().optional(),
    price: z.number().positive().optional(),
    sku: z
      .string()
      .min(1)
      .max(100)
      .regex(/^[A-Za-z0-9-]+$/)
      .optional(),
    category: z.string().min(1).max(100).nullable().optional(),
    stockQuantity: z.number().int().nonnegative().optional(),
    isActive: z.boolean().optional(),
    updatedBy: z.string().max(255).optional(),
  })
  .refine((data) => Object.keys(data).filter((k) => k !== 'version').length > 0, {
    message: 'At least one field besides version must be provided for update',
  });

export const ListProductsQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().positive().max(100).default(20),
  category: z.string().optional(),
  isActive: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().nonnegative().optional(),
});

export const ProductIdParamSchema = z.object({
  id: z.string().uuid(),
});

export type CreateProductDto = z.infer<typeof CreateProductSchema>;
export type UpdateProductDto = z.infer<typeof UpdateProductSchema>;
export type ListProductsQueryDto = z.infer<typeof ListProductsQuerySchema>;
