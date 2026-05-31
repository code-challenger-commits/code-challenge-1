import {
  CreateProductSchema,
  ListProductsQuerySchema,
  ProductIdParamSchema,
  UpdateProductSchema,
} from '../../../src/components/products/api/product.validator';

describe('product.validator', () => {
  describe('CreateProductSchema', () => {
    it('when given valid data should parse successfully', () => {
      const result = CreateProductSchema.parse({
        name: 'Widget',
        price: 9.99,
        sku: 'WIDGET-001',
      });

      expect(result.name).toBe('Widget');
      expect(result.price).toBe(9.99);
    });
  });

  describe('UpdateProductSchema', () => {
    it('when body is empty should fail refinement', () => {
      expect(() => UpdateProductSchema.parse({})).toThrow();
    });

    it('when version is missing should fail', () => {
      expect(() => UpdateProductSchema.parse({ name: 'Updated' })).toThrow();
    });

    it('when at least one field plus version is provided should parse', () => {
      const result = UpdateProductSchema.parse({ name: 'Updated', version: 1 });

      expect(result.name).toBe('Updated');
      expect(result.version).toBe(1);
    });
  });

  describe('ListProductsQuerySchema', () => {
    it('when isActive is true should transform to boolean true', () => {
      const result = ListProductsQuerySchema.parse({ isActive: 'true' });

      expect(result.isActive).toBe(true);
    });

    it('when isActive is false should transform to boolean false', () => {
      const result = ListProductsQuerySchema.parse({ isActive: 'false' });

      expect(result.isActive).toBe(false);
    });

    it('when isActive is omitted should remain undefined', () => {
      const result = ListProductsQuerySchema.parse({});

      expect(result.isActive).toBeUndefined();
    });

    it('when query params are strings should coerce numbers', () => {
      const result = ListProductsQuerySchema.parse({
        cursor: 'abc',
        limit: '10',
        minPrice: '5',
        maxPrice: '100',
      });

      expect(result.cursor).toBe('abc');
      expect(result.limit).toBe(10);
      expect(result.minPrice).toBe(5);
      expect(result.maxPrice).toBe(100);
    });
  });

  describe('ProductIdParamSchema', () => {
    it('when id is not a uuid should fail', () => {
      expect(() => ProductIdParamSchema.parse({ id: 'not-a-uuid' })).toThrow();
    });
  });
});
