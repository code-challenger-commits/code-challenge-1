import {
  CreateProductInput,
  ListProductsFilter,
  PaginatedProducts,
  Product,
} from '../../../src/components/products/domain/product.entity';
import { ProductRepository } from '../../../src/components/products/domain/product.repository.interface';
import { ProductService } from '../../../src/components/products/domain/product.service';
import {
  ConflictError,
  DatabaseError,
  NotFoundError,
  VersionConflictError,
} from '../../../src/libraries/errors';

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

function createMockRepository(overrides: Partial<ProductRepository> = {}): ProductRepository {
  return {
    create: jest.fn(),
    findById: jest.fn(),
    findBySku: jest.fn(),
    list: jest.fn(),
    update: jest.fn(),
    softDelete: jest.fn(),
    ...overrides,
  };
}

describe('ProductService', () => {
  describe('createProduct', () => {
    it('when given valid product data should create product and return entity', async () => {
      const input: CreateProductInput = {
        name: 'Widget',
        price: 49.99,
        sku: 'WIDGET-001',
      };
      const expected = createProduct({ name: 'Widget', sku: 'WIDGET-001', price: 49.99 });
      const repository = createMockRepository({
        findBySku: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue(expected),
      });
      const service = new ProductService(repository);

      const result = await service.createProduct(input);

      expect(result).toEqual(expected);
      expect(repository.create).toHaveBeenCalledWith(input);
    });

    it('when SKU already exists among active products should throw ConflictError', async () => {
      const repository = createMockRepository({
        findBySku: jest.fn().mockResolvedValue(createProduct({ isActive: true })),
      });
      const service = new ProductService(repository);

      await expect(
        service.createProduct({ name: 'Dup', price: 10, sku: 'TEST-001' }),
      ).rejects.toThrow(ConflictError);
    });

    it('when SKU exists but product is inactive should allow creation', async () => {
      const input: CreateProductInput = {
        name: 'Widget',
        price: 49.99,
        sku: 'REUSED-SKU',
      };
      const expected = createProduct({ name: 'Widget', sku: 'REUSED-SKU', price: 49.99 });
      const repository = createMockRepository({
        findBySku: jest
          .fn()
          .mockResolvedValue(createProduct({ sku: 'REUSED-SKU', isActive: false })),
        create: jest.fn().mockResolvedValue(expected),
      });
      const service = new ProductService(repository);

      const result = await service.createProduct(input);

      expect(result).toEqual(expected);
      expect(repository.create).toHaveBeenCalledWith(input);
    });

    it('when repository create fails should throw DatabaseError', async () => {
      const repository = createMockRepository({
        findBySku: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockRejectedValue(new Error('db down')),
      });
      const service = new ProductService(repository);

      await expect(
        service.createProduct({ name: 'Widget', price: 10, sku: 'NEW-001' }),
      ).rejects.toThrow(DatabaseError);
    });
  });

  describe('getProduct', () => {
    it('when product exists should return product', async () => {
      const product = createProduct();
      const repository = createMockRepository({
        findById: jest.fn().mockResolvedValue(product),
      });
      const service = new ProductService(repository);

      await expect(service.getProduct(product.id)).resolves.toEqual(product);
    });

    it('when product does not exist should throw NotFoundError', async () => {
      const repository = createMockRepository({
        findById: jest.fn().mockResolvedValue(null),
      });
      const service = new ProductService(repository);

      await expect(service.getProduct('missing-id')).rejects.toThrow(NotFoundError);
    });
  });

  describe('updateProduct', () => {
    it('when product exists and version matches should update and return product', async () => {
      const existing = createProduct({ version: 1 });
      const updated = createProduct({ name: 'Updated Name', version: 2 });
      const repository = createMockRepository({
        findById: jest.fn().mockResolvedValue(existing),
        update: jest.fn().mockResolvedValue(updated),
      });
      const service = new ProductService(repository);

      const result = await service.updateProduct(
        existing.id,
        { name: 'Updated Name', version: 1 },
        true,
      );

      expect(result.name).toBe('Updated Name');
      expect(repository.update).toHaveBeenCalledWith(
        existing.id,
        { name: 'Updated Name', version: 1 },
        1,
      );
    });

    it('when version mismatch should throw VersionConflictError', async () => {
      const existing = createProduct({ version: 2 });
      const repository = createMockRepository({
        findById: jest.fn().mockResolvedValue(existing),
      });
      const service = new ProductService(repository);

      await expect(
        service.updateProduct(existing.id, { name: 'Updated', version: 1 }, true),
      ).rejects.toThrow(VersionConflictError);
    });

    it('when repository update returns null should throw VersionConflictError', async () => {
      const existing = createProduct({ version: 1 });
      const repository = createMockRepository({
        findById: jest.fn().mockResolvedValue(existing),
        update: jest.fn().mockResolvedValue(null),
      });
      const service = new ProductService(repository);

      await expect(
        service.updateProduct(existing.id, { name: 'Updated', version: 1 }, true),
      ).rejects.toThrow(VersionConflictError);
    });

    it('when duplicate SKU among active products should throw ConflictError', async () => {
      const existing = createProduct({ sku: 'OLD-SKU', version: 1 });
      const repository = createMockRepository({
        findById: jest.fn().mockResolvedValue(existing),
        findBySku: jest.fn().mockResolvedValue(createProduct({ sku: 'NEW-SKU', isActive: true })),
      });
      const service = new ProductService(repository);

      await expect(
        service.updateProduct(existing.id, { sku: 'NEW-SKU', version: 1 }, true),
      ).rejects.toThrow(ConflictError);
    });

    it('when duplicate SKU but inactive should allow update', async () => {
      const existing = createProduct({ sku: 'OLD-SKU', version: 1 });
      const updated = createProduct({ sku: 'NEW-SKU', version: 2 });
      const repository = createMockRepository({
        findById: jest.fn().mockResolvedValue(existing),
        findBySku: jest.fn().mockResolvedValue(createProduct({ sku: 'NEW-SKU', isActive: false })),
        update: jest.fn().mockResolvedValue(updated),
      });
      const service = new ProductService(repository);

      await expect(
        service.updateProduct(existing.id, { sku: 'NEW-SKU', version: 1 }, true),
      ).resolves.toEqual(updated);
    });

    it('when product does not exist should throw NotFoundError', async () => {
      const repository = createMockRepository({
        findById: jest.fn().mockResolvedValue(null),
      });
      const service = new ProductService(repository);

      await expect(
        service.updateProduct('missing-id', { name: 'Updated', version: 1 }, true),
      ).rejects.toThrow(NotFoundError);
    });

    it('when repository update returns null should throw VersionConflictError', async () => {
      const existing = createProduct({ version: 1 });
      const repository = createMockRepository({
        findById: jest.fn().mockResolvedValue(existing),
        update: jest.fn().mockResolvedValue(null),
      });
      const service = new ProductService(repository);

      await expect(
        service.updateProduct(existing.id, { name: 'Updated', version: 1 }, true),
      ).rejects.toThrow(VersionConflictError);
    });

    it('when partial is false should merge with existing values', async () => {
      const existing = createProduct({
        name: 'Original',
        description: 'Original desc',
        price: 10,
        sku: 'KEEP-SKU',
        category: 'books',
        stockQuantity: 5,
        isActive: true,
        version: 1,
      });
      const updated = createProduct({ name: 'Replaced', price: 10, sku: 'KEEP-SKU', version: 2 });
      const repository = createMockRepository({
        findById: jest.fn().mockResolvedValue(existing),
        update: jest.fn().mockResolvedValue(updated),
      });
      const service = new ProductService(repository);

      await service.updateProduct(existing.id, { name: 'Replaced', version: 1 }, false);

      expect(repository.update).toHaveBeenCalledWith(
        existing.id,
        {
          name: 'Replaced',
          description: 'Original desc',
          price: 10,
          sku: 'KEEP-SKU',
          category: 'books',
          stockQuantity: 5,
          isActive: true,
          version: 1,
          updatedBy: undefined,
        },
        1,
      );
    });

    it('when SKU is unchanged should skip duplicate check', async () => {
      const existing = createProduct({ sku: 'SAME-SKU', version: 1 });
      const updated = createProduct({ name: 'Renamed', sku: 'SAME-SKU', version: 2 });
      const repository = createMockRepository({
        findById: jest.fn().mockResolvedValue(existing),
        findBySku: jest.fn(),
        update: jest.fn().mockResolvedValue(updated),
      });
      const service = new ProductService(repository);

      await service.updateProduct(
        existing.id,
        { name: 'Renamed', sku: 'SAME-SKU', version: 1 },
        true,
      );

      expect(repository.findBySku).not.toHaveBeenCalled();
    });
  });

  describe('deleteProduct', () => {
    it('when product exists should soft delete', async () => {
      const repository = createMockRepository({
        softDelete: jest.fn().mockResolvedValue(true),
      });
      const service = new ProductService(repository);

      await expect(service.deleteProduct('some-id')).resolves.toBeUndefined();
    });

    it('when product does not exist should throw NotFoundError', async () => {
      const repository = createMockRepository({
        softDelete: jest.fn().mockResolvedValue(false),
      });
      const service = new ProductService(repository);

      await expect(service.deleteProduct('missing-id')).rejects.toThrow(NotFoundError);
    });
  });

  describe('listProducts', () => {
    it('should delegate to repository', async () => {
      const filter: ListProductsFilter = { limit: 20 };
      const paginated: PaginatedProducts = {
        data: [createProduct()],
        pagination: { limit: 20, nextCursor: null, hasNext: false },
      };
      const repository = createMockRepository({
        list: jest.fn().mockResolvedValue(paginated),
      });
      const service = new ProductService(repository);

      await expect(service.listProducts(filter)).resolves.toEqual(paginated);
    });
  });
});
