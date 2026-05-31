import { PaginatedProducts, Product } from '../../../src/components/products/domain/product.entity';
import { CachedProductService } from '../../../src/components/products/domain/cached-product.service';
import { IProductService } from '../../../src/components/products/domain/product.service.interface';
import { CacheService } from '../../../src/libraries/cache/cache.service';
import { resetConfigCache } from '../../../src/libraries/config';

jest.mock('../../../src/libraries/observability', () => ({
  cacheHitsTotal: { inc: jest.fn() },
  cacheMissesTotal: { inc: jest.fn() },
}));

function createProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    name: 'Test Product',
    description: 'A test product',
    price: 99.99,
    sku: 'TEST-001',
    category: 'electronics',
    stockQuantity: 10,
    isActive: true,
    version: 1,
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    createdBy: 'tester',
    updatedBy: 'tester',
    ...overrides,
  };
}

function createMockProductService(): jest.Mocked<IProductService> {
  return {
    createProduct: jest.fn(),
    listProducts: jest.fn(),
    getProduct: jest.fn(),
    updateProduct: jest.fn(),
    deleteProduct: jest.fn(),
  };
}

function createMockCacheService(): jest.Mocked<
  Pick<CacheService, 'get' | 'set' | 'delete' | 'deletePattern' | 'hashKey'>
> {
  return {
    get: jest.fn(),
    set: jest.fn(),
    delete: jest.fn(),
    deletePattern: jest.fn(),
    hashKey: jest.fn().mockReturnValue('filter-hash'),
  };
}

describe('CachedProductService', () => {
  let productService: jest.Mocked<IProductService>;
  let cacheService: ReturnType<typeof createMockCacheService>;
  let service: CachedProductService;

  beforeEach(() => {
    process.env.DATABASE_URL = 'postgresql://localhost:5432/test';
    resetConfigCache();
    productService = createMockProductService();
    cacheService = createMockCacheService();
    service = new CachedProductService(productService, cacheService as unknown as CacheService);
  });

  describe('createProduct', () => {
    it('should create product and invalidate list caches', async () => {
      const product = createProduct();
      productService.createProduct.mockResolvedValue(product);
      cacheService.deletePattern.mockResolvedValue(2);

      const result = await service.createProduct({ name: 'Test', price: 10, sku: 'SKU-1' });

      expect(result).toEqual(product);
      expect(cacheService.deletePattern).toHaveBeenCalledWith('products:list:*');
    });
  });

  describe('listProducts', () => {
    it('should return cached list on cache hit', async () => {
      const cached: PaginatedProducts = {
        data: [createProduct()],
        pagination: { limit: 10, hasNext: false, nextCursor: null },
      };
      cacheService.get.mockResolvedValue(cached);

      const result = await service.listProducts({ limit: 10 });

      expect(result).toEqual(cached);
      expect(productService.listProducts).not.toHaveBeenCalled();
    });

    it('should fetch and cache list on cache miss', async () => {
      const fetched: PaginatedProducts = {
        data: [createProduct()],
        pagination: { limit: 10, hasNext: false, nextCursor: null },
      };
      cacheService.get.mockResolvedValue(null);
      productService.listProducts.mockResolvedValue(fetched);

      const result = await service.listProducts({ limit: 10 });

      expect(result).toEqual(fetched);
      expect(cacheService.set).toHaveBeenCalledWith('products:list:filter-hash', fetched, {
        ttl: 60,
      });
    });
  });

  describe('getProduct', () => {
    it('should return cached product on cache hit', async () => {
      const product = createProduct();
      cacheService.get.mockResolvedValue(product);

      const result = await service.getProduct(product.id);

      expect(result).toEqual(product);
      expect(productService.getProduct).not.toHaveBeenCalled();
    });

    it('should fetch and cache product on cache miss', async () => {
      const product = createProduct();
      cacheService.get.mockResolvedValue(null);
      productService.getProduct.mockResolvedValue(product);

      const result = await service.getProduct(product.id);

      expect(result).toEqual(product);
      expect(cacheService.set).toHaveBeenCalledWith(`product:${product.id}`, product, { ttl: 300 });
    });
  });

  describe('updateProduct', () => {
    it('should update product and invalidate caches', async () => {
      const product = createProduct({ version: 2 });
      productService.updateProduct.mockResolvedValue(product);

      const result = await service.updateProduct(product.id, { version: 1, name: 'Updated' }, true);

      expect(result).toEqual(product);
      expect(cacheService.delete).toHaveBeenCalledWith(`product:${product.id}`);
      expect(cacheService.deletePattern).toHaveBeenCalledWith('products:list:*');
    });
  });

  describe('deleteProduct', () => {
    it('should delete product and invalidate caches', async () => {
      const id = '11111111-1111-1111-1111-111111111111';
      productService.deleteProduct.mockResolvedValue(undefined);

      await service.deleteProduct(id, 'admin');

      expect(productService.deleteProduct).toHaveBeenCalledWith(id, 'admin');
      expect(cacheService.delete).toHaveBeenCalledWith(`product:${id}`);
      expect(cacheService.deletePattern).toHaveBeenCalledWith('products:list:*');
    });
  });
});
