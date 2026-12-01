import { Pool, types } from 'pg';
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
];
const canonicalColumns = new Map(canonicalColumnNames.map((name) => [name.toLowerCase(), name]));
types.setTypeParser(1700, (value) => Number(value));
let pool;
export function getPool() {
    if (!pool) {
        const connectionString = process.env.DATABASE_URL;
        if (!connectionString) {
            throw new Error('DATABASE_URL must be configured');
        }
        const config = {
            connectionString,
            max: process.env.VERCEL === '1' ? 1 : 10,
            idleTimeoutMillis: 30000,
            connectionTimeoutMillis: 15000,
        };
        pool = new Pool(config);
        pool.on('error', (error) => {
            console.error('Unexpected PostgreSQL pool error', error);
        });
    }
    return pool;
}
export async function query(client, text, values = []) {
    const result = await client.query(text, values);
    const rows = result.rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [canonicalColumns.get(key.toLowerCase()) ?? key, value])));
    return { rows, rowCount: result.rowCount ?? 0 };
}
export async function withTransaction(action, isolationLevel = 'READ COMMITTED') {
    const client = await getPool().connect();
    try {
        await client.query(`BEGIN ISOLATION LEVEL ${isolationLevel}`);
        const result = await action(client);
        await client.query('COMMIT');
        return result;
    }
    catch (error) {
        try {
            await client.query('ROLLBACK');
        }
        catch (rollbackError) {
            console.error('Failed to roll back database transaction', rollbackError);
        }
        throw error;
    }
    finally {
        client.release();
    }
}
export async function closePool() {
    if (pool) {
        const currentPool = pool;
        pool = undefined;
        await currentPool.end();
    }
}
