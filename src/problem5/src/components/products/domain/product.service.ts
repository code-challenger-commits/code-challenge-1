import {
  ConflictError,
  DatabaseError,
  NotFoundError,
  VersionConflictError,
  ErrorCode,
} from '../../../libraries/errors';
import { childLogger } from '../../../libraries/logger';
import {
  productsCreatedTotal,
  productsUpdatedTotal,
  productsDeletedTotal,
  productListQueriesTotal,
  dbVersionConflictsTotal,
} from '../../../libraries/observability';
import {
  CreateProductInput,
  ListProductsFilter,
  PaginatedProducts,
  Product,
  UpdateProductInput,
} from './product.entity';
import { ProductRepository } from './product.repository.interface';
import { IProductService } from './product.service.interface';

const logger = childLogger('ProductService');

export class ProductService implements IProductService {
  constructor(private readonly repository: ProductRepository) {}

  async createProduct(input: CreateProductInput): Promise<Product> {
    try {
      const existing = await this.repository.findBySku(input.sku);
      // Check if SKU exists among active products only
      if (existing && existing.isActive) {
        throw new ConflictError(
          `Product with SKU ${input.sku} already exists`,
          ErrorCode.DUPLICATE_SKU,
        );
      }
      const product = await this.repository.create(input);
      productsCreatedTotal.inc();
      logger.info({ productId: product.id, sku: product.sku }, 'Product created');
      return product;
    } catch (error) {
      if (error instanceof ConflictError) {
        throw error;
      }
      logger.error({ error }, 'Failed to create product');
      throw new DatabaseError('Product creation failed');
    }
  }

  async listProducts(filter: ListProductsFilter): Promise<PaginatedProducts> {
    const hasFilter = !!(
      filter.category ||
      filter.isActive !== undefined ||
      filter.minPrice ||
      filter.maxPrice
    );
    productListQueriesTotal.inc({ has_filter: hasFilter.toString() });
    return this.repository.list(filter);
  }

  async getProduct(id: string): Promise<Product> {
    const product = await this.repository.findById(id);
    if (!product) {
      throw new NotFoundError('Product', id);
    }
    return product;
  }

  async updateProduct(id: string, input: UpdateProductInput, partial: boolean): Promise<Product> {
    const existing = await this.repository.findById(id);
    if (!existing) {
      throw new NotFoundError('Product', id);
    }

    // Check version match for optimistic locking
    if (input.version !== existing.version) {
      dbVersionConflictsTotal.inc();
      throw new VersionConflictError(existing.version, input.version);
    }

    // SKU duplicate check - only among active products
    if (input.sku && input.sku !== existing.sku) {
      const duplicate = await this.repository.findBySku(input.sku);
      if (duplicate && duplicate.isActive) {
        throw new ConflictError(
          `Product with SKU ${input.sku} already exists`,
          ErrorCode.DUPLICATE_SKU,
        );
      }
    }

    const payload = partial ? input : this.buildFullUpdatePayload(input, existing);
    const updated = await this.repository.update(id, payload, input.version);

    // If update returns null, version conflict occurred
    if (!updated) {
      dbVersionConflictsTotal.inc();
      throw new VersionConflictError(existing.version, input.version);
    }

    productsUpdatedTotal.inc();
    logger.info({ productId: id }, 'Product updated');
    return updated;
  }

  async deleteProduct(id: string, updatedBy?: string): Promise<void> {
    const deleted = await this.repository.softDelete(id, updatedBy);
    if (!deleted) {
      throw new NotFoundError('Product', id);
    }
    productsDeletedTotal.inc();
    logger.info({ productId: id }, 'Product soft-deleted');
  }

  private buildFullUpdatePayload(input: UpdateProductInput, existing: Product): UpdateProductInput {
    return {
      version: input.version,
      name: input.name ?? existing.name,
      description: input.description !== undefined ? input.description : existing.description,
      price: input.price ?? existing.price,
      sku: input.sku ?? existing.sku,
      category: input.category !== undefined ? input.category : existing.category,
      stockQuantity: input.stockQuantity ?? existing.stockQuantity,
      isActive: input.isActive ?? existing.isActive,
      updatedBy: input.updatedBy,
    };
  }
}
