import { DataSource } from 'typeorm';
import { ProductSchema } from '../../components/products/data-access/product.schema';
import { InitialProductMigration1700000000000 } from '../../migrations/1700000000000-InitialProductMigration';

let dataSource: DataSource | null = null;

export function createDataSource(databaseUrl: string): DataSource {
  return new DataSource({
    type: 'postgres',
    url: databaseUrl,
    entities: [ProductSchema],
    migrations: [InitialProductMigration1700000000000],
    synchronize: false,
    extra: {
      max: 10,
      connectionTimeoutMillis: 30000,
    },
  });
}

export async function initializeDatabase(databaseUrl: string): Promise<DataSource> {
  if (dataSource?.isInitialized) {
    return dataSource;
  }

  dataSource = createDataSource(databaseUrl);
  await dataSource.initialize();
  await dataSource.runMigrations();
  return dataSource;
}

export function getDataSource(): DataSource {
  if (!dataSource?.isInitialized) {
    throw new Error('Database not initialized');
  }
  return dataSource;
}

export async function closeDatabase(): Promise<void> {
  if (dataSource?.isInitialized) {
    await dataSource.destroy();
    dataSource = null;
  }
}

export async function isDatabaseHealthy(): Promise<boolean> {
  try {
    const ds = getDataSource();
    await ds.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

export function resetDataSourceForTests(): void {
  dataSource = null;
}
