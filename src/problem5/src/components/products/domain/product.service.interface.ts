import {
  CreateProductInput,
  ListProductsFilter,
  PaginatedProducts,
  Product,
  UpdateProductInput,
} from './product.entity';

/**
 * Interface for product service operations
 * Implemented by both ProductService and CachedProductService
 */
export interface IProductService {
  createProduct(input: CreateProductInput): Promise<Product>;
  listProducts(filter: ListProductsFilter): Promise<PaginatedProducts>;
  getProduct(id: string): Promise<Product>;
  updateProduct(id: string, input: UpdateProductInput, partial: boolean): Promise<Product>;
  deleteProduct(id: string, updatedBy?: string): Promise<void>;
}
