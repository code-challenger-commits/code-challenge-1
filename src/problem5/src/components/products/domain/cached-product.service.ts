import { CacheService } from '../../../libraries/cache/cache.service';
import { loadConfig } from '../../../libraries/config';
import { childLogger } from '../../../libraries/logger';
import { cacheHitsTotal, cacheMissesTotal } from '../../../libraries/observability';
import {
  CreateProductInput,
  ListProductsFilter,
  PaginatedProducts,
  Product,
  UpdateProductInput,
} from './product.entity';
import { IProductService } from './product.service.interface';

const logger = childLogger('CachedProductService');

const CACHE_PREFIX = {
  PRODUCT: 'product:',
  PRODUCT_LIST: 'products:list:',
};

/**
 * Caching decorator for ProductService
 * Implements cache-aside pattern with automatic invalidation
 */
export class CachedProductService implements IProductService {
  private cacheService: CacheService;
  private readonly cacheTtlProductById: number;
  private readonly cacheTtlProductList: number;

  constructor(
    private readonly productService: IProductService,
    cacheService?: CacheService,
  ) {
    this.cacheService = cacheService || new CacheService();
    const config = loadConfig();
    this.cacheTtlProductById = config.CACHE_TTL_PRODUCT_BY_ID;
    this.cacheTtlProductList = config.CACHE_TTL_PRODUCT_LIST;
  }

  async createProduct(input: CreateProductInput): Promise<Product> {
    const product = await this.productService.createProduct(input);

    // Invalidate list caches
    await this.invalidateListCaches();

    return product;
  }

  async listProducts(filter: ListProductsFilter): Promise<PaginatedProducts> {
    // Generate cache key from filter
    const filterHash = this.cacheService.hashKey(filter as unknown as Record<string, unknown>);
    const cacheKey = `${CACHE_PREFIX.PRODUCT_LIST}${filterHash}`;

    // Try cache first
    const cached = await this.cacheService.get<PaginatedProducts>(cacheKey);
    if (cached) {
      cacheHitsTotal.inc({ cache_key_type: 'product_list' });
      logger.debug({ cacheKey }, 'Cache hit for product list');
      return cached;
    }

    // Cache miss - fetch from database
    cacheMissesTotal.inc({ cache_key_type: 'product_list' });
    logger.debug({ cacheKey }, 'Cache miss for product list');
    const result = await this.productService.listProducts(filter);

    // Store in cache
    await this.cacheService.set(cacheKey, result, { ttl: this.cacheTtlProductList });

    return result;
  }

  async getProduct(id: string): Promise<Product> {
    const cacheKey = `${CACHE_PREFIX.PRODUCT}${id}`;

    // Try cache first
    const cached = await this.cacheService.get<Product>(cacheKey);
    if (cached) {
      cacheHitsTotal.inc({ cache_key_type: 'product_by_id' });
      logger.debug({ productId: id }, 'Cache hit for product');
      return cached;
    }

    // Cache miss - fetch from database
    cacheMissesTotal.inc({ cache_key_type: 'product_by_id' });
    logger.debug({ productId: id }, 'Cache miss for product');
    const product = await this.productService.getProduct(id);

    // Store in cache
    await this.cacheService.set(cacheKey, product, { ttl: this.cacheTtlProductById });

    return product;
  }

  async updateProduct(id: string, input: UpdateProductInput, partial: boolean): Promise<Product> {
    const product = await this.productService.updateProduct(id, input, partial);

    // Invalidate caches
    await this.invalidateProductCache(id);
    await this.invalidateListCaches();

    return product;
  }

  async deleteProduct(id: string, updatedBy?: string): Promise<void> {
    await this.productService.deleteProduct(id, updatedBy);

    // Invalidate caches
    await this.invalidateProductCache(id);
    await this.invalidateListCaches();
  }

  /**
   * Invalidate cache for a specific product
   */
  private async invalidateProductCache(id: string): Promise<void> {
    const cacheKey = `${CACHE_PREFIX.PRODUCT}${id}`;
    await this.cacheService.delete(cacheKey);
    logger.debug({ productId: id }, 'Invalidated product cache');
  }

  /**
   * Invalidate all list query caches
   */
  private async invalidateListCaches(): Promise<void> {
    const pattern = `${CACHE_PREFIX.PRODUCT_LIST}*`;
    const count = await this.cacheService.deletePattern(pattern);
    logger.debug({ count }, 'Invalidated product list caches');
  }
}
