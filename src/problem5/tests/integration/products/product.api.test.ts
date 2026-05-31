import { Express } from 'express';
import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import request from 'supertest';
import { createApp } from '../../../src/app';
import { resetConfigCache, loadConfig } from '../../../src/libraries/config';
import {
  closeDatabase,
  initializeDatabase,
  resetDataSourceForTests,
} from '../../../src/libraries/database';
import { createLogger } from '../../../src/libraries/logger';

describe('Product API Integration', () => {
  let container: StartedPostgreSqlContainer;
  let app: Express;

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:18-alpine').start();
    process.env.DATABASE_URL = container.getConnectionUri();
    process.env.NODE_ENV = 'test';
    process.env.LOG_LEVEL = 'error';
    resetConfigCache();
    createLogger('error');
    await initializeDatabase(container.getConnectionUri());
    app = createApp(loadConfig());
  }, 120000);

  afterAll(async () => {
    await closeDatabase();
    resetDataSourceForTests();
    if (container) {
      await container.stop();
    }
  });

  describe('POST /api/v1/products', () => {
    it('when product data is valid should return 201 with created product', async () => {
      const response = await request(app).post('/api/v1/products').send({
        name: 'Integration Widget',
        sku: 'INT-001',
        price: 29.99,
        category: 'gadgets',
        stockQuantity: 5,
      });

      expect(response.status).toBe(201);
      expect(response.body.name).toBe('Integration Widget');
      expect(response.body.sku).toBe('INT-001');
      expect(response.body.id).toBeDefined();
    });

    it('when SKU already exists should return 409 Conflict', async () => {
      await request(app).post('/api/v1/products').send({
        name: 'First',
        sku: 'DUP-001',
        price: 10,
      });

      const response = await request(app).post('/api/v1/products').send({
        name: 'Duplicate',
        sku: 'DUP-001',
        price: 20,
      });

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('DUPLICATE_SKU');
    });

    it('when validation fails should return 400', async () => {
      const response = await request(app)
        .post('/api/v1/products')
        .send({ name: '', sku: 'bad sku!', price: -1 });

      expect(response.status).toBe(400);
    });
  });

  describe('GET /api/v1/products', () => {
    it('should return paginated list with filters', async () => {
      await request(app).post('/api/v1/products').send({
        name: 'Listed Product',
        sku: 'LIST-001',
        price: 15,
        category: 'books',
      });

      const response = await request(app).get('/api/v1/products').query({ category: 'books' });

      expect(response.status).toBe(200);
      expect(response.body.data.length).toBeGreaterThanOrEqual(1);
      expect(response.body.pagination).toBeDefined();
      expect(response.body.pagination.limit).toBeDefined();
    });

    it('should filter by isActive, minPrice, and maxPrice', async () => {
      await request(app).post('/api/v1/products').send({
        name: 'Filter Active',
        sku: 'FIL-ACTIVE',
        price: 50,
      });
      const inactive = await request(app).post('/api/v1/products').send({
        name: 'Filter Inactive',
        sku: 'FIL-INACTIVE',
        price: 25,
      });
      await request(app).delete(`/api/v1/products/${inactive.body.id}`);

      const activeResponse = await request(app)
        .get('/api/v1/products')
        .query({ isActive: 'true', minPrice: 40, maxPrice: 60 });
      expect(activeResponse.status).toBe(200);
      expect(activeResponse.body.data.some((p: { sku: string }) => p.sku === 'FIL-ACTIVE')).toBe(
        true,
      );
      expect(activeResponse.body.data.some((p: { sku: string }) => p.sku === 'FIL-INACTIVE')).toBe(
        false,
      );

      const inactiveResponse = await request(app)
        .get('/api/v1/products')
        .query({ isActive: 'false' });
      expect(inactiveResponse.status).toBe(200);
      expect(
        inactiveResponse.body.data.some((p: { sku: string }) => p.sku === 'FIL-INACTIVE'),
      ).toBe(true);
    });
  });

  describe('GET /api/v1/products/:id', () => {
    it('when product exists should return 200', async () => {
      const created = await request(app).post('/api/v1/products').send({
        name: 'Detail Product',
        sku: 'DET-001',
        price: 99,
      });

      const response = await request(app).get(`/api/v1/products/${created.body.id}`);

      expect(response.status).toBe(200);
      expect(response.body.sku).toBe('DET-001');
    });

    it('when product does not exist should return 404', async () => {
      const response = await request(app).get(
        '/api/v1/products/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      );

      expect(response.status).toBe(404);
    });
  });

  describe('PATCH /api/v1/products/:id', () => {
    it('should update product fields', async () => {
      const created = await request(app).post('/api/v1/products').send({
        name: 'Patch Me',
        sku: 'PATCH-001',
        price: 40,
      });

      const response = await request(app)
        .patch(`/api/v1/products/${created.body.id}`)
        .send({ name: 'Patched Name', price: 45, version: 1 });

      expect(response.status).toBe(200);
      expect(response.body.name).toBe('Patched Name');
      expect(Number(response.body.price)).toBe(45);
      expect(response.body.version).toBe(2);
    });

    it('when body is empty should return 400', async () => {
      const created = await request(app).post('/api/v1/products').send({
        name: 'Empty Patch',
        sku: 'PATCH-EMPTY',
        price: 10,
      });

      const response = await request(app)
        .patch(`/api/v1/products/${created.body.id}`)
        .send({ version: 1 });

      expect(response.status).toBe(400);
    });

    it('when product does not exist should return 404', async () => {
      const response = await request(app)
        .patch('/api/v1/products/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
        .send({ name: 'Missing', version: 1 });

      expect(response.status).toBe(404);
    });

    it('when id is invalid should return 400', async () => {
      const response = await request(app)
        .patch('/api/v1/products/not-a-uuid')
        .send({ name: 'Bad Id' });

      expect(response.status).toBe(400);
    });
  });

  describe('PUT /api/v1/products/:id', () => {
    it('should perform full update preserving omitted fields', async () => {
      const created = await request(app).post('/api/v1/products').send({
        name: 'Put Me',
        sku: 'PUT-001',
        price: 30,
        category: 'tools',
        stockQuantity: 8,
      });

      const response = await request(app)
        .put(`/api/v1/products/${created.body.id}`)
        .send({ name: 'Put Updated', price: 35, sku: 'PUT-001', version: 1 });

      expect(response.status).toBe(200);
      expect(response.body.name).toBe('Put Updated');
      expect(Number(response.body.price)).toBe(35);
      expect(response.body.category).toBe('tools');
      expect(response.body.stockQuantity).toBe(8);
      expect(response.body.version).toBe(2);
    });
  });

  describe('DELETE /api/v1/products/:id', () => {
    it('should soft delete product and return 204', async () => {
      const created = await request(app).post('/api/v1/products').send({
        name: 'Delete Me',
        sku: 'DEL-001',
        price: 12,
      });

      const deleteResponse = await request(app).delete(`/api/v1/products/${created.body.id}`);
      expect(deleteResponse.status).toBe(204);

      const getResponse = await request(app).get(`/api/v1/products/${created.body.id}`);
      expect(getResponse.status).toBe(200);
      expect(getResponse.body.isActive).toBe(false);
    });

    it('when product does not exist should return 404', async () => {
      const response = await request(app).delete(
        '/api/v1/products/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
      );

      expect(response.status).toBe(404);
    });
  });

  describe('Health endpoints', () => {
    it('GET /health should return 200', async () => {
      const response = await request(app).get('/health');
      expect(response.status).toBe(200);
      expect(response.body.status).toBe('ok');
    });

    it('GET /health/ready should return 200 when DB is healthy', async () => {
      const response = await request(app).get('/health/ready');
      expect(response.status).toBe(200);
      expect(response.body.status).toBe('ready');
    });
  });

  describe('Optimistic Locking with Version Field', () => {
    it('should include version in product response', async () => {
      const response = await request(app).post('/api/v1/products').send({
        name: 'Version Test',
        sku: 'VER-001',
        price: 10,
      });

      expect(response.status).toBe(201);
      expect(response.body.version).toBe(1);
    });

    it('should require version field in update requests', async () => {
      const created = await request(app).post('/api/v1/products').send({
        name: 'Version Product',
        sku: 'VER-002',
        price: 10,
      });

      const response = await request(app)
        .patch(`/api/v1/products/${created.body.id}`)
        .send({ name: 'Updated without version' });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should return 409 VERSION_CONFLICT when version mismatch', async () => {
      const created = await request(app).post('/api/v1/products').send({
        name: 'Conflict Test',
        sku: 'VER-003',
        price: 10,
      });

      const response = await request(app)
        .patch(`/api/v1/products/${created.body.id}`)
        .send({ name: 'Wrong version', version: 999 });

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('VERSION_CONFLICT');
      expect(response.body.error.details).toBeDefined();
      expect(response.body.error.details.expectedVersion).toBe(1);
      expect(response.body.error.details.providedVersion).toBe(999);
    });

    it('should increment version on successful update', async () => {
      const created = await request(app).post('/api/v1/products').send({
        name: 'Increment Test',
        sku: 'VER-004',
        price: 10,
      });

      const updated = await request(app)
        .patch(`/api/v1/products/${created.body.id}`)
        .send({ name: 'Updated Name', version: 1 });

      expect(updated.status).toBe(200);
      expect(updated.body.version).toBe(2);
    });

    it('should handle concurrent update attempts correctly', async () => {
      const created = await request(app).post('/api/v1/products').send({
        name: 'Concurrent Test',
        sku: 'VER-005',
        price: 10,
      });

      // First update succeeds
      const firstUpdate = await request(app)
        .patch(`/api/v1/products/${created.body.id}`)
        .send({ name: 'First Update', version: 1 });
      expect(firstUpdate.status).toBe(200);
      expect(firstUpdate.body.version).toBe(2);

      // Second update with stale version fails
      const secondUpdate = await request(app)
        .patch(`/api/v1/products/${created.body.id}`)
        .send({ name: 'Second Update', version: 1 });
      expect(secondUpdate.status).toBe(409);
      expect(secondUpdate.body.error.code).toBe('VERSION_CONFLICT');
    });
  });

  describe('Cursor-Based Pagination', () => {
    beforeEach(async () => {
      // Create multiple products for pagination testing
      for (let i = 1; i <= 5; i++) {
        await request(app)
          .post('/api/v1/products')
          .send({
            name: `Pagination Product ${i}`,
            sku: `PAG-${String(i).padStart(3, '0')}`,
            price: i * 10,
          });
        // Small delay to ensure different timestamps
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    });

    it('should return pagination metadata with cursor', async () => {
      const response = await request(app).get('/api/v1/products').query({ limit: 2 });

      expect(response.status).toBe(200);
      expect(response.body.pagination).toBeDefined();
      expect(response.body.pagination.limit).toBe(2);
      expect(response.body.pagination.hasNext).toBeDefined();
      expect(response.body.pagination.nextCursor).toBeDefined();
      expect(response.body.data).toHaveLength(2);
    });

    it('should paginate through results using cursor', async () => {
      const page1 = await request(app).get('/api/v1/products').query({ limit: 2 });
      expect(page1.body.data).toHaveLength(2);
      expect(page1.body.pagination.hasNext).toBe(true);

      const cursor = page1.body.pagination.nextCursor;
      const page2 = await request(app).get('/api/v1/products').query({ cursor, limit: 2 });
      expect(page2.body.data).toHaveLength(2);

      // Ensure no duplicates
      const page1Ids = page1.body.data.map((p: { id: string }) => p.id);
      const page2Ids = page2.body.data.map((p: { id: string }) => p.id);
      const intersection = page1Ids.filter((id: string) => page2Ids.includes(id));
      expect(intersection).toHaveLength(0);
    });

    it('should return hasNext false on last page', async () => {
      const response = await request(app).get('/api/v1/products').query({ limit: 100 });

      expect(response.status).toBe(200);
      expect(response.body.pagination.hasNext).toBe(false);
      expect(response.body.pagination.nextCursor).toBeNull();
    });

    it('should return 400 for invalid cursor', async () => {
      const response = await request(app)
        .get('/api/v1/products')
        .query({ cursor: 'invalid-cursor!!!' });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('INVALID_CURSOR');
    });
  });

  describe('Partial Unique Index - SKU Reuse After Soft Delete', () => {
    it('should allow creating new product with SKU of soft-deleted product', async () => {
      // Create and soft delete product
      const created = await request(app).post('/api/v1/products').send({
        name: 'Original Product',
        sku: 'REUSE-001',
        price: 10,
      });
      await request(app).delete(`/api/v1/products/${created.body.id}`);

      // Create new product with same SKU
      const newProduct = await request(app).post('/api/v1/products').send({
        name: 'New Product',
        sku: 'REUSE-001',
        price: 20,
      });

      expect(newProduct.status).toBe(201);
      expect(newProduct.body.sku).toBe('REUSE-001');
    });

    it('should prevent duplicate SKU among active products', async () => {
      await request(app).post('/api/v1/products').send({
        name: 'Active Product',
        sku: 'ACTIVE-001',
        price: 10,
      });

      const duplicate = await request(app).post('/api/v1/products').send({
        name: 'Duplicate',
        sku: 'ACTIVE-001',
        price: 20,
      });

      expect(duplicate.status).toBe(409);
      expect(duplicate.body.error.code).toBe('DUPLICATE_SKU');
    });

    it('should allow reactivating soft-deleted product', async () => {
      const created = await request(app).post('/api/v1/products').send({
        name: 'Reactivate Test',
        sku: 'REACT-001',
        price: 10,
      });

      // Delete increments version from 1 to 2
      await request(app).delete(`/api/v1/products/${created.body.id}`);

      // Fetch current version after soft delete
      const deleted = await request(app).get(`/api/v1/products/${created.body.id}`);
      expect(deleted.body.isActive).toBe(false);
      expect(deleted.body.version).toBe(2);

      // Reactivate using version 2
      const reactivated = await request(app)
        .patch(`/api/v1/products/${created.body.id}`)
        .send({ isActive: true, version: 2 });

      expect(reactivated.status).toBe(200);
      expect(reactivated.body.isActive).toBe(true);
      expect(reactivated.body.version).toBe(3);
    });
  });

  describe('Standardized Error Response Format', () => {
    it('should include timestamp and correlationId in all errors', async () => {
      const response = await request(app).post('/api/v1/products').send({
        name: '',
        sku: 'invalid sku',
        price: -1,
      });

      expect(response.status).toBe(400);
      expect(response.body.error).toBeDefined();
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(response.body.error.message).toBeDefined();
      expect(response.body.error.timestamp).toBeDefined();
      expect(response.body.error.correlationId).toBeDefined();

      // Validate timestamp format
      const timestamp = new Date(response.body.error.timestamp);
      expect(timestamp.toISOString()).toBe(response.body.error.timestamp);
    });

    it('should include details for VERSION_CONFLICT errors', async () => {
      const created = await request(app).post('/api/v1/products').send({
        name: 'Error Detail Test',
        sku: 'ERR-001',
        price: 10,
      });

      const response = await request(app)
        .patch(`/api/v1/products/${created.body.id}`)
        .send({ name: 'Updated', version: 99 });

      expect(response.status).toBe(409);
      expect(response.body.error.details).toBeDefined();
      expect(response.body.error.details.expectedVersion).toBe(1);
      expect(response.body.error.details.providedVersion).toBe(99);
    });

    it('should return consistent error format for NOT_FOUND', async () => {
      const response = await request(app).get(
        '/api/v1/products/00000000-0000-0000-0000-000000000000',
      );

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('NOT_FOUND');
      expect(response.body.error.timestamp).toBeDefined();
      expect(response.body.error.correlationId).toBeDefined();
    });
  });
});
