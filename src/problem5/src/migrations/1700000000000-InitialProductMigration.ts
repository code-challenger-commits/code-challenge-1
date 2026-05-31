import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialProductMigration1700000000000 implements MigrationInterface {
  name = 'InitialProductMigration1700000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS products (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(255) NOT NULL,
        description TEXT,
        price DECIMAL(10, 2) NOT NULL CHECK (price > 0),
        sku VARCHAR(100) NOT NULL,
        category VARCHAR(100),
        stock_quantity INTEGER DEFAULT 0 CHECK (stock_quantity >= 0),
        is_active BOOLEAN DEFAULT true,
        version INTEGER DEFAULT 1 NOT NULL,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW(),
        created_by VARCHAR(255),
        updated_by VARCHAR(255)
      )
    `);

    // Partial unique index - SKU unique only among active products
    await queryRunner.query(
      `CREATE UNIQUE INDEX idx_products_sku_active ON products(sku) WHERE is_active = true`,
    );

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_products_category ON products(category)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_products_is_active ON products(is_active)`,
    );

    // Composite indexes for cursor-based pagination
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_products_created_at_id ON products(created_at DESC, id)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_products_price_id ON products(price, id)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_products_name_id ON products(name, id)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS products`);
  }
}
