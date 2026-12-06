import { NextFunction, Request, Response } from 'express';
import { ProductsOrder, QueryWithDate } from './orders.types';
import { findSomeProductOrders, registerOneProductsOrder } from './orders.mo';

export const registerOneOrder = async (
  req: Request<object, object, ProductsOrder>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { registeredAt, firstSkuName, insertedCount } = await registerOneProductsOrder(req.body);
    if (insertedCount > 0) {
      res.status(201).json({
        isSuccess: true,
        message: `${registeredAt}: ${firstSkuName} ${
          insertedCount === 1
            ? 'の注文を登録しました'
            : `他、計${new Intl.NumberFormat('ja-JP-u-nu-fullwide').format(insertedCount)}件の注文を登録しました`
        }`,
      });
    } else {
      res.status(500).json({
        isSuccess: true,
        message: `💥👻💥${registeredAt}: 注文の登録に失敗しました`,
      });
    }
  } catch (err: unknown) {
    console.error(err);
    res.status(500).json({
      isSuccess: false,
      message: `💥⁉️💥${new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Tokyo' })}: 注文の登録に失敗しました`,
    });
    next(err);
  }
};

export const findSomeOrders = async (
  req: Request<object, object, object, QueryWithDate>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const orderHistories = await findSomeProductOrders(req.query.date, req.query.date_type, req.query.registered_at);
    res.status(200).json(orderHistories);
  } catch (err: unknown) {
    console.error(err);
    res.status(500);
    next(err);
  }
};
