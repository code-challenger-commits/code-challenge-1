import {
  CreateProductInput,
  ListProductsFilter,
  PaginatedProducts,
  Product,
  UpdateProductInput,
} from './product.entity';

export interface ProductRepository {
  create(input: CreateProductInput): Promise<Product>;
  findById(id: string): Promise<Product | null>;
  findBySku(sku: string): Promise<Product | null>;
  list(filter: ListProductsFilter): Promise<PaginatedProducts>;
  update(id: string, input: UpdateProductInput, expectedVersion: number): Promise<Product | null>;
  softDelete(id: string, updatedBy?: string): Promise<boolean>;
}
