import { Router } from 'express';
import { TypeOrmProductRepository } from '../../components/products/data-access/product.repository';
import { ProductController } from '../../components/products/api/product.controller';
import { createProductRoutes } from '../../components/products/api/product.routes';
import { ProductService } from '../../components/products/domain/product.service';
import { CachedProductService } from '../../components/products/domain/cached-product.service';
import { isRedisConnected } from '../../libraries/cache';

export function createV1Routes(): Router {
  const router = Router();
  const repository = new TypeOrmProductRepository();
  const baseService = new ProductService(repository);

  // Use cached service if Redis is available, otherwise fall back to base service
  const service = isRedisConnected() ? new CachedProductService(baseService) : baseService;
  const controller = new ProductController(service);

  router.use('/products', createProductRoutes(controller));
  return router;
}
