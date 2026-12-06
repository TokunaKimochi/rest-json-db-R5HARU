// 商品発注ＦＡＸの履歴を残す

import { DataBaseError, db, pgp } from '@/db';
import { fromDate, toCalendarDate } from '@internationalized/date';
import { ProductsOrder, QueryWithDate } from './orders.types';
import { selectedOrdersHistorySchema } from './orders.schemas';

const currentDate = {
  toPostgres: () => 'CURRENT_DATE',
  rawType: true,
};

const orderHistoryColumnSet = new pgp.helpers.ColumnSet(
  [
    {
      name: 'order_date',
      init: () => currentDate,
    },
    'sku_id',
    'sku_name',
    'case_quantity',
    'inner_carton_quantity',
    'display_category_name',
    'internal_code',
    'jan_code',
    'order_quantity',
    'order_unit',
    'delivery_date',
    'delivery_time_slot',
    {
      name: 'components',
      init: (col) => JSON.stringify(col.value),
    },
    {
      name: 'combinations',
      init: (col) => JSON.stringify(col.value),
    },
    {
      name: 'remark',
      init: (col) => (col.value as string) ?? null,
    },
  ],
  { table: 'product_orders_print_history' }
);

interface InsertedOrderResult {
  registeredAt: string;
  firstSkuName: string | null;
  insertedCount: number;
}

export const registerOneProductsOrder = async (body: ProductsOrder): Promise<InsertedOrderResult> => {
  const result = await db.tx('record-order-history', async (t) => {
    await t
      .proc('create_year_range_partition_by_date', ['product_orders_print_history', currentDate])
      .catch((err: string) => Promise.reject(new DataBaseError(err)));

    if (body.products.length === 0) {
      return {
        registeredAt: new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Tokyo' }),
        firstSkuName: null,
        insertedCount: 0,
      };
    }

    const insertQuery = `${pgp.helpers.insert(
      body.products,
      orderHistoryColumnSet
    )} RETURNING registered_at::text, sku_name`;

    const insertedRows = await t.many<{
      registered_at: string;
      sku_name: string;
    }>(insertQuery);

    return {
      registeredAt: insertedRows[0].registered_at,
      firstSkuName: insertedRows[0].sku_name,
      insertedCount: insertedRows.length,
    };
  });
  return result;
};

const textCastedOrdersColumns =
  'id, order_date, registered_at::text, sku_id, sku_name, case_quantity, inner_carton_quantity, display_category_name, internal_code, jan_code, order_quantity, order_unit, delivery_date, delivery_time_slot, components, combinations, remark';

export const findSomeProductOrders = async (
  targetDate: Date,
  dateType: QueryWithDate['date_type'],
  registeredAt?: string
) => {
  const toDateStr = (date: Date) => {
    const d = new Date(date);
    return d.toLocaleDateString('sv-SE', {
      timeZone: 'Asia/Tokyo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  };
  const todayStr = toDateStr(new Date());
  const dateStr = toDateStr(targetDate);
  const aYearAgoStr =
    dateType === 'delivery_date'
      ? ((date: Date) => {
          const aYearAgo = fromDate(date, 'Asia/Tokyo').subtract({ years: 1 });
          return toCalendarDate(aYearAgo).toString();
        })(targetDate)
      : null;

  if (dateStr < todayStr) {
    const endDate = new Date(targetDate);
    endDate.setDate(endDate.getDate() + 15);
    const dayAfterEndDateStr = toDateStr(endDate);
    // 一回の注文 (FAX) をピンポイントで返す
    if (registeredAt) {
      const rows = await db
        .manyOrNone<unknown>(
          `SELECT ${textCastedOrdersColumns} FROM product_orders_print_history WHERE order_date = $1 AND registered_at = $2::timestamptz`,
          [dateStr, registeredAt]
        )
        .catch((err: string) => Promise.reject(new DataBaseError(err)));
      const result = selectedOrdersHistorySchema.parse(rows);
      return result;
    }
    // 過去の発注履歴を「納品日」基準で返す
    if (aYearAgoStr) {
      const rows = await db
        .manyOrNone<unknown>(
          `SELECT ${textCastedOrdersColumns} FROM product_orders_print_history WHERE order_date >= $1 AND delivery_date >= $2 AND delivery_date < $3 ORDER BY delivery_date DESC`,
          [aYearAgoStr, dateStr, dayAfterEndDateStr]
        )
        .catch((err: string) => Promise.reject(new DataBaseError(err)));
      const result = selectedOrdersHistorySchema.parse(rows);
      return result;
    }
    // 過去の発注履歴を「発注日」基準で返す
    const rows = await db
      .manyOrNone<unknown>(
        `SELECT ${textCastedOrdersColumns} FROM product_orders_print_history WHERE order_date >= $1 AND order_date < $2 ORDER BY registered_at DESC`,
        [dateStr, dayAfterEndDateStr]
      )
      .catch((err: string) => Promise.reject(new DataBaseError(err)));
    const result = selectedOrdersHistorySchema.parse(rows);
    return result;
  }
  // 今日以降、納品予定の発注を「納品日」基準で返す
  if (aYearAgoStr) {
    const rows = await db
      .manyOrNone<unknown>(
        `SELECT ${textCastedOrdersColumns} FROM product_orders_print_history WHERE order_date >= $1 AND delivery_date >= $2 ORDER BY delivery_date DESC`,
        [aYearAgoStr, dateStr]
      )
      .catch((err: string) => Promise.reject(new DataBaseError(err)));
    const result = selectedOrdersHistorySchema.parse(rows);
    return result;
  }
  // 今日の発注履歴を返す
  const rows = await db
    .manyOrNone<unknown>(
      `SELECT ${textCastedOrdersColumns} FROM product_orders_print_history WHERE order_date >= $1 ORDER BY registered_at DESC`,
      [dateStr]
    )
    .catch((err: string) => Promise.reject(new DataBaseError(err)));
  const result = selectedOrdersHistorySchema.parse(rows);
  return result;
};
