import { Repository } from 'typeorm';
import { getDataSource } from '../../../libraries/database';
import {
  CreateProductInput,
  ListProductsFilter,
  PaginatedProducts,
  Product,
  UpdateProductInput,
} from '../domain/product.entity';
import { ProductRepository } from '../domain/product.repository.interface';
import { ProductSchema } from './product.schema';
import { decodeCursor, encodeCursor } from './cursor-utils';

function mapToProduct(entity: ProductSchema): Product {
  return {
    id: entity.id,
    name: entity.name,
    description: entity.description,
    price: Number(entity.price),
    sku: entity.sku,
    category: entity.category,
    stockQuantity: entity.stockQuantity,
    isActive: entity.isActive,
    version: entity.version,
    createdAt: entity.createdAt,
    updatedAt: entity.updatedAt,
    createdBy: entity.createdBy,
    updatedBy: entity.updatedBy,
  };
}

function mapRawRowToProduct(row: Record<string, unknown>): Product {
  return {
    id: row.id as string,
    name: row.name as string,
    description: row.description as string | null,
    price: Number(row.price),
    sku: row.sku as string,
    category: row.category as string | null,
    stockQuantity: Number(row.stock_quantity ?? row.stockQuantity),
    isActive: Boolean(row.is_active ?? row.isActive),
    version: Number(row.version),
    createdAt: new Date((row.created_at ?? row.createdAt) as string | Date),
    updatedAt: new Date((row.updated_at ?? row.updatedAt) as string | Date),
    createdBy: (row.created_by ?? row.createdBy) as string | null,
    updatedBy: (row.updated_by ?? row.updatedBy) as string | null,
  };
}

export class TypeOrmProductRepository implements ProductRepository {
  private get repo(): Repository<ProductSchema> {
    return getDataSource().getRepository(ProductSchema);
  }

  async create(input: CreateProductInput): Promise<Product> {
    const entity = this.repo.create({
      name: input.name,
      description: input.description ?? null,
      price: input.price.toFixed(2),
      sku: input.sku,
      category: input.category ?? null,
      stockQuantity: input.stockQuantity ?? 0,
      isActive: true,
      createdBy: input.createdBy ?? null,
      updatedBy: input.createdBy ?? null,
    });
    const saved = await this.repo.save(entity);
    return mapToProduct(saved);
  }

  async findById(id: string): Promise<Product | null> {
    const entity = await this.repo.findOne({ where: { id } });
    return entity ? mapToProduct(entity) : null;
  }

  async findBySku(sku: string): Promise<Product | null> {
    const entity = await this.repo.findOne({ where: { sku } });
    return entity ? mapToProduct(entity) : null;
  }

  async list(filter: ListProductsFilter): Promise<PaginatedProducts> {
    const limit = filter.limit;
    const qb = this.repo.createQueryBuilder('product');

    // Apply filters
    if (filter.category) {
      qb.andWhere('product.category = :category', { category: filter.category });
    }
    if (filter.isActive !== undefined) {
      qb.andWhere('product.is_active = :isActive', { isActive: filter.isActive });
    }
    if (filter.minPrice !== undefined) {
      qb.andWhere('product.price >= :minPrice', { minPrice: filter.minPrice });
    }
    if (filter.maxPrice !== undefined) {
      qb.andWhere('product.price <= :maxPrice', { maxPrice: filter.maxPrice });
    }

    // Apply cursor pagination
    if (filter.cursor) {
      const { createdAt, id } = decodeCursor(filter.cursor);
      qb.andWhere(
        '(product.created_at < :createdAt OR (product.created_at = :createdAt AND product.id < :id))',
        { createdAt, id },
      );
    }

    // Order by created_at DESC, id DESC for consistent pagination
    qb.orderBy('product.created_at', 'DESC').addOrderBy('product.id', 'DESC');

    // Fetch one extra to determine if there are more results
    qb.take(limit + 1);

    const results = await qb.getMany();
    const hasNext = results.length > limit;
    const data = results.slice(0, limit);

    const nextCursor =
      hasNext && data.length > 0
        ? encodeCursor({
            createdAt: data[data.length - 1].createdAt,
            id: data[data.length - 1].id,
          })
        : null;

    return {
      data: data.map(mapToProduct),
      pagination: {
        limit,
        nextCursor,
        hasNext,
      },
    };
  }

  async update(
    id: string,
    input: UpdateProductInput,
    expectedVersion: number,
  ): Promise<Product | null> {
    // Build update set dynamically
    const updateSet: Partial<ProductSchema> = {};

    if (input.name !== undefined) updateSet.name = input.name;
    if (input.description !== undefined) updateSet.description = input.description;
    if (input.price !== undefined) updateSet.price = input.price.toFixed(2);
    if (input.sku !== undefined) updateSet.sku = input.sku;
    if (input.category !== undefined) updateSet.category = input.category;
    if (input.stockQuantity !== undefined) updateSet.stockQuantity = input.stockQuantity;
    if (input.isActive !== undefined) updateSet.isActive = input.isActive;
    if (input.updatedBy !== undefined) updateSet.updatedBy = input.updatedBy ?? null;

    // Perform optimistic locking update with version increment
    const result = await this.repo
      .createQueryBuilder()
      .update(ProductSchema)
      .set({
        ...updateSet,
        version: () => 'version + 1', // SQL expression to increment version
      })
      .where('id = :id AND version = :version', { id, version: expectedVersion })
      .returning('*')
      .execute();

    // Return null if no rows affected (version mismatch or not found)
    if (!result.affected || result.affected === 0) {
      return null;
    }

    return mapRawRowToProduct(result.raw[0] as Record<string, unknown>);
  }

  async softDelete(id: string, updatedBy?: string): Promise<boolean> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) {
      return false;
    }

    entity.isActive = false;
    if (updatedBy !== undefined) {
      entity.updatedBy = updatedBy;
    }

    await this.repo.save(entity);
    return true;
  }
}
