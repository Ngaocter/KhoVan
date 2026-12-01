import { Pool, types, type PoolClient, type PoolConfig, type QueryResultRow } from 'pg'

const canonicalColumnNames = [
  'Id', 'Email', 'DisplayName', 'PasswordHash', 'Role', 'WarehouseId', 'IsActive',
  'TokenVersion', 'LastLoginAt', 'CreatedAt', 'Code', 'Name', 'Address', 'ParentId',
  'TaxCode', 'ContactName', 'Phone', 'Sku', 'ImageKey', 'CategoryId', 'Unit',
  'UnitCost', 'MinimumStock', 'Category', 'CategoryName', 'Warehouse', 'WarehouseName',
  'Quantity', 'UpdatedAt', 'StockValue', 'StockStatus', 'DocumentNumber', 'Type',
  'Status', 'Reason', 'SourceWarehouse', 'DestinationWarehouse', 'CreatedBy',
  'ReviewedBy', 'ReviewedAt', 'ReviewReason', 'ParentName', 'Lines', 'Notes', 'SourceWarehouseId',
  'DestinationWarehouseId', 'SupplierId', 'CustomerId', 'DocumentId', 'ProductId',
  'UnitCost', 'QuantityDelta', 'QuantityAfter', 'Action', 'EntityType', 'EntityId',
  'Details', 'PerformedBy', 'WarehouseCode', 'Product', 'ProductName', 'ImageUsage',
  'ActiveAdmins', 'activeProducts', 'activeWarehouses', 'pendingDocuments',
  'inventoryValue', 'Count', 'Day', 'total',
] as const

const canonicalColumns = new Map(
  canonicalColumnNames.map((name) => [name.toLowerCase(), name]),
)
types.setTypeParser(1700, (value) => Number(value))

export type QueryResult<Row extends QueryResultRow = QueryResultRow> = {
  rows: Row[]
  rowCount: number
}

export type DatabaseClient = Pick<Pool, 'query'> | Pick<PoolClient, 'query'>
export type IsolationLevel = 'READ COMMITTED' | 'SERIALIZABLE'

let pool: Pool | undefined

export function getPool(): Pool {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL
    if (!connectionString) {
      throw new Error('DATABASE_URL must be configured')
    }

    const config: PoolConfig = {
      connectionString,
      max: process.env.VERCEL === '1' ? 1 : 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 15000,
    }
    pool = new Pool(config)
    pool.on('error', (error) => {
      console.error('Unexpected PostgreSQL pool error', error)
    })
  }
  return pool
}

export async function query<Row extends QueryResultRow = QueryResultRow>(
  client: DatabaseClient,
  text: string,
  values: unknown[] = [],
): Promise<QueryResult<Row>> {
  const result = await client.query<Row>(text, values)
  const rows = result.rows.map((row) => Object.fromEntries(
    Object.entries(row).map(([key, value]) => [canonicalColumns.get(key.toLowerCase()) ?? key, value]),
  ) as Row)
  return { rows, rowCount: result.rowCount ?? 0 }
}

export async function withTransaction<T>(
  action: (client: PoolClient) => Promise<T>,
  isolationLevel: IsolationLevel = 'READ COMMITTED',
): Promise<T> {
  const client = await getPool().connect()
  try {
    await client.query(`BEGIN ISOLATION LEVEL ${isolationLevel}`)
    const result = await action(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackError) {
      console.error('Failed to roll back database transaction', rollbackError)
    }
    throw error
  } finally {
    client.release()
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    const currentPool = pool
    pool = undefined
    await currentPool.end()
  }
}
