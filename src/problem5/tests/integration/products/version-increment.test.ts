import { Express } from 'express';
import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import request from 'supertest';
import { createApp } from '../../../src/app';
import { resetConfigCache, loadConfig } from '../../../src/libraries/config';
import {
  closeDatabase,
  getDataSource,
  initializeDatabase,
  resetDataSourceForTests,
} from '../../../src/libraries/database';
import { createLogger } from '../../../src/libraries/logger';

describe('Product Version Increment Integration Tests', () => {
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

  describe('Version field increment on update', () => {
    it('should increment version in database when product is updated via PATCH', async () => {
      // Create product
      const createResponse = await request(app).post('/api/v1/products').send({
        name: 'Version Test Product',
        sku: 'VER-INC-001',
        price: 100,
        category: 'test',
      });

      expect(createResponse.status).toBe(201);
      const productId = createResponse.body.id;
      expect(createResponse.body.version).toBe(1);

      // Update product
      const updateResponse = await request(app)
        .patch(`/api/v1/products/${productId}`)
        .send({ name: 'Updated Name', version: 1 });

      expect(updateResponse.status).toBe(200);
      expect(updateResponse.body.version).toBe(2);

      // Query database directly to verify version
      const dataSource = getDataSource();
      const dbResult = await dataSource.query('SELECT version FROM products WHERE id = $1', [
        productId,
      ]);

      expect(dbResult).toHaveLength(1);
      expect(dbResult[0].version).toBe(2);
    });

    it('should increment version in database when product is updated via PUT', async () => {
      // Create product
      const createResponse = await request(app).post('/api/v1/products').send({
        name: 'Version Test Product 2',
        sku: 'VER-INC-002',
        price: 50,
        category: 'test',
      });

      expect(createResponse.status).toBe(201);
      const productId = createResponse.body.id;

      // Update product with PUT
      const updateResponse = await request(app)
        .put(`/api/v1/products/${productId}`)
        .send({ name: 'Fully Updated', sku: 'VER-INC-002', price: 75, version: 1 });

      expect(updateResponse.status).toBe(200);
      expect(updateResponse.body.version).toBe(2);

      // Query database directly
      const dataSource = getDataSource();
      const dbResult = await dataSource.query('SELECT version FROM products WHERE id = $1', [
        productId,
      ]);

      expect(dbResult[0].version).toBe(2);
    });

    it('should increment version in database on soft delete', async () => {
      // Create product
      const createResponse = await request(app).post('/api/v1/products').send({
        name: 'Delete Version Test',
        sku: 'VER-INC-003',
        price: 25,
      });

      expect(createResponse.status).toBe(201);
      const productId = createResponse.body.id;

      // Soft delete product
      const deleteResponse = await request(app).delete(`/api/v1/products/${productId}`);
      expect(deleteResponse.status).toBe(204);

      // Query database directly to verify version increment on delete
      const dataSource = getDataSource();
      const dbResult = await dataSource.query(
        'SELECT version, is_active FROM products WHERE id = $1',
        [productId],
      );

      expect(dbResult[0].is_active).toBe(false);
      expect(dbResult[0].version).toBe(2); // Version incremented from 1 to 2
    });

    it('should handle multiple sequential updates with correct version increments', async () => {
      // Create product
      const createResponse = await request(app).post('/api/v1/products').send({
        name: 'Multi Update Test',
        sku: 'VER-INC-004',
        price: 10,
      });

      const productId = createResponse.body.id;

      // First update
      const update1 = await request(app)
        .patch(`/api/v1/products/${productId}`)
        .send({ price: 20, version: 1 });
      expect(update1.body.version).toBe(2);

      // Verify in DB
      const dataSource = getDataSource();
      let dbResult = await dataSource.query('SELECT version FROM products WHERE id = $1', [
        productId,
      ]);
      expect(dbResult[0].version).toBe(2);

      // Second update
      const update2 = await request(app)
        .patch(`/api/v1/products/${productId}`)
        .send({ price: 30, version: 2 });
      expect(update2.body.version).toBe(3);

      // Verify in DB
      dbResult = await dataSource.query('SELECT version FROM products WHERE id = $1', [productId]);
      expect(dbResult[0].version).toBe(3);

      // Third update
      const update3 = await request(app)
        .patch(`/api/v1/products/${productId}`)
        .send({ price: 40, version: 3 });
      expect(update3.body.version).toBe(4);

      // Verify in DB
      dbResult = await dataSource.query('SELECT version FROM products WHERE id = $1', [productId]);
      expect(dbResult[0].version).toBe(4);
    });

    it('should reject update with stale version number', async () => {
      // Create product
      const createResponse = await request(app).post('/api/v1/products').send({
        name: 'Stale Version Test',
        sku: 'VER-INC-005',
        price: 15,
      });

      const productId = createResponse.body.id;

      // First update succeeds
      const update1 = await request(app)
        .patch(`/api/v1/products/${productId}`)
        .send({ price: 25, version: 1 });
      expect(update1.status).toBe(200);
      expect(update1.body.version).toBe(2);

      // Second update with stale version should fail
      const update2 = await request(app)
        .patch(`/api/v1/products/${productId}`)
        .send({ price: 35, version: 1 }); // Using stale version 1

      expect(update2.status).toBe(409);
      expect(update2.body.error.code).toBe('VERSION_CONFLICT');

      // Verify database version hasn't changed
      const dataSource = getDataSource();
      const dbResult = await dataSource.query('SELECT version, price FROM products WHERE id = $1', [
        productId,
      ]);
      expect(dbResult[0].version).toBe(2);
      expect(Number(dbResult[0].price)).toBe(25); // Price should still be 25, not 35
    });

    it('should ensure returned version matches database version after update', async () => {
      // Create product
      const createResponse = await request(app).post('/api/v1/products').send({
        name: 'Match Version Test',
        sku: 'VER-INC-006',
        price: 45,
      });

      const productId = createResponse.body.id;

      // Update product
      const updateResponse = await request(app)
        .patch(`/api/v1/products/${productId}`)
        .send({ name: 'Updated Match Test', version: 1 });

      expect(updateResponse.status).toBe(200);
      const returnedVersion = updateResponse.body.version;

      // Query database
      const dataSource = getDataSource();
      const dbResult = await dataSource.query('SELECT version FROM products WHERE id = $1', [
        productId,
      ]);
      const dbVersion = dbResult[0].version;

      // They must match
      expect(returnedVersion).toBe(dbVersion);
      expect(returnedVersion).toBe(2);
    });
  });
});
