import { z } from 'zod';
import { productsOrderSchema, queryWithDateSchema } from './orders.schemas';

export type ProductsOrder = z.infer<typeof productsOrderSchema>;
export type QueryWithDate = z.infer<typeof queryWithDateSchema>;
