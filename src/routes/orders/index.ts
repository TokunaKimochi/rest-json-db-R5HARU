import { RequestHandler, Router } from 'express';
import { validateRequest } from '../../middleWares';
import * as controllers from './orders.co';
import { productsOrderSchema, queryWithDateSchema } from './orders.schemas';

const router = Router();

router
  .route('/')
  .get(
    validateRequest({ query: queryWithDateSchema }) as RequestHandler,
    controllers.findSomeOrders as unknown as RequestHandler
  )
  .post(
    validateRequest({ body: productsOrderSchema }) as RequestHandler,
    controllers.registerOneOrder as RequestHandler
  );

export default router;
