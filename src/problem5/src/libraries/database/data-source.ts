import { DataSource } from 'typeorm';
import { ProductSchema } from '../../components/products/data-access/product.schema';
import { InitialProductMigration1700000000000 } from '../../migrations/1700000000000-InitialProductMigration';

export const AppDataSource = new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: [ProductSchema],
  migrations: [InitialProductMigration1700000000000],
  synchronize: false,
  logging: false,
});
