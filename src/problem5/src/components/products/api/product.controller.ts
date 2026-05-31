import { Request, Response } from 'express';
import { IProductService } from '../domain/product.service.interface';
import { CreateProductDto, ListProductsQueryDto, UpdateProductDto } from './product.validator';

export class ProductController {
  constructor(private readonly productService: IProductService) {}

  createProduct = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as CreateProductDto;
    const product = await this.productService.createProduct(body);
    res.status(201).json(product);
  };

  listProducts = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as ListProductsQueryDto;
    const result = await this.productService.listProducts(query);
    res.status(200).json(result);
  };

  getProduct = async (req: Request, res: Response): Promise<void> => {
    const product = await this.productService.getProduct(req.params.id);
    res.status(200).json(product);
  };

  updateProduct = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as UpdateProductDto;
    const partial = req.method === 'PATCH';
    const product = await this.productService.updateProduct(req.params.id, body, partial);
    res.status(200).json(product);
  };

  deleteProduct = async (req: Request, res: Response): Promise<void> => {
    const updatedBy = (req.body as { updatedBy?: string } | undefined)?.updatedBy;
    await this.productService.deleteProduct(req.params.id, updatedBy);
    res.status(204).send();
  };
}
