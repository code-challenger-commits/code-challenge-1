import { Router } from 'express';
import { asyncHandler, validateRequest } from '../../../libraries/middleware';
import { ProductController } from './product.controller';
import {
  CreateProductSchema,
  ListProductsQuerySchema,
  ProductIdParamSchema,
  UpdateProductSchema,
} from './product.validator';

export function createProductRoutes(controller: ProductController): Router {
  const router = Router();

  router.post(
    '/',
    validateRequest(CreateProductSchema, 'body'),
    asyncHandler(controller.createProduct),
  );
  router.get(
    '/',
    validateRequest(ListProductsQuerySchema, 'query'),
    asyncHandler(controller.listProducts),
  );
  router.get(
    '/:id',
    validateRequest(ProductIdParamSchema, 'params'),
    asyncHandler(controller.getProduct),
  );
  router.put(
    '/:id',
    validateRequest(ProductIdParamSchema, 'params'),
    validateRequest(UpdateProductSchema, 'body'),
    asyncHandler(controller.updateProduct),
  );
  router.patch(
    '/:id',
    validateRequest(ProductIdParamSchema, 'params'),
    validateRequest(UpdateProductSchema, 'body'),
    asyncHandler(controller.updateProduct),
  );
  router.delete(
    '/:id',
    validateRequest(ProductIdParamSchema, 'params'),
    asyncHandler(controller.deleteProduct),
  );

  return router;
}
