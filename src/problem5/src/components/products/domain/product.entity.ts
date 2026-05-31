export interface Product {
  id: string;
  name: string;
  description: string | null;
  price: number;
  sku: string;
  category: string | null;
  stockQuantity: number;
  isActive: boolean;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string | null;
  updatedBy: string | null;
}

export interface CreateProductInput {
  name: string;
  description?: string;
  price: number;
  sku: string;
  category?: string;
  stockQuantity?: number;
  createdBy?: string;
}

export interface UpdateProductInput {
  version: number;
  name?: string;
  description?: string | null;
  price?: number;
  sku?: string;
  category?: string | null;
  stockQuantity?: number;
  isActive?: boolean;
  updatedBy?: string;
}

export interface ListProductsFilter {
  cursor?: string;
  limit: number;
  category?: string;
  isActive?: boolean;
  minPrice?: number;
  maxPrice?: number;
}

export interface PaginatedProducts {
  data: Product[];
  pagination: {
    limit: number;
    nextCursor: string | null;
    hasNext: boolean;
  };
}
