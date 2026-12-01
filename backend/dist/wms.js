import { randomUUID } from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import { authenticate, authorize } from './auth.js';
import { getPool, query, withTransaction } from './db.js';
import { uuidSchema } from './ids.js';
import { deleteProductImage, saveProductImage } from './product-image-storage.js';
import { canManageCatalog, canSeeFinancialData, canViewCatalog, canViewDocuments, canViewReports, } from './permissions.js';
import { isProductImageKey, isUploadedProductImageKey, productImageExtension, } from './product-images.js';
const catalogDefinitions = {
    categories: {
        table: 'categories',
        select: 'SELECT c.id, c.code, c.name, c.parentid, p.name AS parentname, c.isactive FROM dbo.categories c LEFT JOIN dbo.categories p ON p.id = c.parentid',
        fields: { code: 'code', name: 'name', parentId: 'parentid' },
        schema: z.object({ code: z.string().trim().min(1).max(30), name: z.string().trim().min(1).max(120), parentId: uuidSchema.nullable().optional() }),
    },
    warehouses: {
        table: 'warehouses',
        select: 'SELECT id, code, name, address, isactive, createdat FROM dbo.warehouses',
        fields: { code: 'code', name: 'name', address: 'address' },
        schema: z.object({ code: z.string().trim().min(1).max(30), name: z.string().trim().min(1).max(150), address: z.string().max(300).nullable().optional() }),
    },
    suppliers: {
        table: 'suppliers',
        select: 'SELECT id, code, name, taxcode, contactname, phone, email, address, isactive FROM dbo.suppliers',
        fields: { code: 'code', name: 'name', taxCode: 'taxcode', contactName: 'contactname', phone: 'phone', email: 'email', address: 'address' },
        schema: z.object({
            code: z.string().trim().min(1).max(30), name: z.string().trim().min(1).max(200),
            taxCode: z.string().max(30).nullable().optional(), contactName: z.string().max(120).nullable().optional(),
            phone: z.string().max(30).nullable().optional(), email: z.string().email().max(254).nullable().optional(),
            address: z.string().max(300).nullable().optional(),
        }),
    },
    customers: {
        table: 'customers',
        select: 'SELECT id, code, name, taxcode, contactname, phone, email, address, isactive FROM dbo.customers',
        fields: { code: 'code', name: 'name', taxCode: 'taxcode', contactName: 'contactname', phone: 'phone', email: 'email', address: 'address' },
        schema: z.object({
            code: z.string().trim().min(1).max(30), name: z.string().trim().min(1).max(200),
            taxCode: z.string().max(30).nullable().optional(), contactName: z.string().max(120).nullable().optional(),
            phone: z.string().max(30).nullable().optional(), email: z.string().email().max(254).nullable().optional(),
            address: z.string().max(300).nullable().optional(),
        }),
    },
    products: {
        table: 'products',
        select: `SELECT p.id, p.sku, p.name, p.imagekey, p.categoryid, c.name AS categoryname, p.unit, p.unitcost, p.minimumstock, p.isactive,
      COALESCE(SUM(i.quantity), 0) AS quantity
      FROM dbo.products p LEFT JOIN dbo.categories c ON c.id = p.categoryid
      LEFT JOIN dbo.inventory i ON i.productid = p.id AND ($1::uuid IS NULL OR i.warehouseid = $1::uuid)
      GROUP BY p.id, p.sku, p.name, p.imagekey, p.categoryid, c.name, p.unit, p.unitcost, p.minimumstock, p.isactive`,
        fields: { sku: 'sku', name: 'name', imageKey: 'imagekey', categoryId: 'categoryid', unit: 'unit', unitCost: 'unitcost', minimumStock: 'minimumstock' },
        schema: z.object({
            sku: z.string().trim().min(1).max(50), name: z.string().trim().min(1).max(200),
            imageKey: z.string().max(50).refine(isProductImageKey).nullable().optional(),
            categoryId: uuidSchema.nullable().optional(), unit: z.string().trim().min(1).max(30),
            unitCost: z.number().nonnegative().max(1000000000), minimumStock: z.number().nonnegative().max(1000000000),
        }),
    },
};
const catalogPatchSchemas = {
    categories: z.object({
        code: z.string().trim().min(1).max(30), name: z.string().trim().min(1).max(120),
        parentId: uuidSchema.nullable().optional(),
    }),
    warehouses: z.object({
        code: z.string().trim().min(1).max(30), name: z.string().trim().min(1).max(150),
        address: z.string().max(300).nullable().optional(),
    }),
    suppliers: z.object({
        code: z.string().trim().min(1).max(30), name: z.string().trim().min(1).max(200),
        taxCode: z.string().max(30).nullable().optional(), contactName: z.string().max(120).nullable().optional(),
        phone: z.string().max(30).nullable().optional(), email: z.string().email().max(254).nullable().optional(),
        address: z.string().max(300).nullable().optional(),
    }),
    customers: z.object({
        code: z.string().trim().min(1).max(30), name: z.string().trim().min(1).max(200),
        taxCode: z.string().max(30).nullable().optional(), contactName: z.string().max(120).nullable().optional(),
        phone: z.string().max(30).nullable().optional(), email: z.string().email().max(254).nullable().optional(),
        address: z.string().max(300).nullable().optional(),
    }),
    products: z.object({
        sku: z.string().trim().min(1).max(50), name: z.string().trim().min(1).max(200),
        imageKey: z.string().max(50).refine(isProductImageKey).nullable().optional(),
        categoryId: uuidSchema.nullable().optional(), unit: z.string().trim().min(1).max(30),
        unitCost: z.number().nonnegative().max(1000000000),
        minimumStock: z.number().nonnegative().max(1000000000),
    }),
};
function isCatalogName(value) {
    return Object.hasOwn(catalogDefinitions, value);
}
function routeParam(value) {
    return typeof value === 'string' ? value : value?.[0] ?? '';
}
function isUniqueViolation(error) {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';
}
export const wmsRouter = express.Router();
const requireReportAccess = (req, res, next) => {
    if (!canViewReports(req.user.role)) {
        res.status(403).json({ error: 'Tài khoản không có quyền xem báo cáo.' });
        return;
    }
    next();
};
wmsRouter.use(authenticate);
wmsRouter.use((req, res, next) => {
    if ((req.user?.role === 'WarehouseManager' || req.user?.role === 'WarehouseStaff') && !req.user.warehouseId) {
        res.status(403).json({ error: 'Tài khoản kho phải được gán kho trước khi sử dụng nghiệp vụ.' });
        return;
    }
    next();
});
wmsRouter.post('/catalog/products/images', authorize('Admin', 'WarehouseManager'), express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '4mb' }), async (req, res, next) => {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(415).json({ error: 'Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.' });
        return;
    }
    const contentType = req.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() ?? '';
    const extension = productImageExtension(contentType, req.body);
    if (!extension) {
        res.status(415).json({ error: 'Định dạng ảnh không khớp với nội dung tệp.' });
        return;
    }
    const imageKey = `upload_${randomUUID()}.${extension}`;
    try {
        await saveProductImage(imageKey, contentType, req.body);
        res.status(201).json({ imageKey });
    }
    catch (error) {
        next(error);
    }
});
wmsRouter.delete('/catalog/products/images/:imageKey', authorize('Admin', 'WarehouseManager'), async (req, res, next) => {
    const imageKey = z.string().max(50).refine(isUploadedProductImageKey).safeParse(routeParam(req.params.imageKey));
    if (!imageKey.success) {
        res.status(400).json({ error: 'Ảnh tải lên không hợp lệ.' });
        return;
    }
    try {
        const usage = await query(getPool(), 'SELECT COUNT(*)::int AS imageusage FROM dbo.products WHERE imagekey = $1', [imageKey.data]);
        if (Number(usage.rows[0]?.ImageUsage ?? 0) > 0) {
            res.status(409).json({ error: 'Ảnh đang được sản phẩm sử dụng.' });
            return;
        }
        await deleteProductImage(imageKey.data);
        res.json({ deleted: true });
    }
    catch (error) {
        if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
            res.status(404).json({ error: 'Không tìm thấy ảnh đã tải lên.' });
            return;
        }
        next(error);
    }
});
wmsRouter.get('/catalog/:resource', async (req, res, next) => {
    const resource = routeParam(req.params.resource);
    if (!isCatalogName(resource)) {
        res.status(404).json({ error: 'Không tìm thấy danh mục.' });
        return;
    }
    if (!canViewCatalog(req.user.role, resource)) {
        res.status(403).json({ error: 'Tài khoản không có quyền xem danh mục này.' });
        return;
    }
    try {
        const definition = catalogDefinitions[resource];
        const warehouseId = req.user?.warehouseId;
        const warehouseScoped = resource === 'warehouses' && Boolean(warehouseId);
        const result = await query(getPool(), `${definition.select}${warehouseScoped ? ' WHERE id = $1' : ''} ORDER BY 2`, resource === 'products' ? [warehouseId ?? null] : warehouseScoped ? [warehouseId] : []);
        const data = result.rows;
        res.json({
            data: resource === 'products' && !canSeeFinancialData(req.user.role)
                ? data.map(({ UnitCost: _unitCost, ...row }) => row)
                : data,
        });
    }
    catch (error) {
        next(error);
    }
});
wmsRouter.post('/catalog/:resource', authorize('Admin', 'WarehouseManager'), async (req, res, next) => {
    const resource = routeParam(req.params.resource);
    if (!isCatalogName(resource)) {
        res.status(404).json({ error: 'Không tìm thấy danh mục.' });
        return;
    }
    if (!canManageCatalog(req.user.role, resource) ||
        (resource === 'warehouses' && req.user.role === 'WarehouseManager')) {
        res.status(403).json({ error: 'Tài khoản không có quyền tạo mục này.' });
        return;
    }
    const definition = catalogDefinitions[resource];
    const parsed = definition.schema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: 'Vui lòng kiểm tra các trường bắt buộc và định dạng dữ liệu.', details: parsed.error.flatten() });
        return;
    }
    try {
        const id = randomUUID();
        const entries = Object.entries(definition.fields);
        const columns = entries.map(([, column]) => column);
        const input = parsed.data;
        const values = [id, ...entries.map(([key]) => input[key] ?? null), req.user.id];
        const placeholders = entries.map((_, index) => `$${index + 2}`).join(', ');
        const created = await withTransaction(async (client) => {
            const result = await query(client, `INSERT INTO dbo.${definition.table} (id, ${columns.join(', ')}) VALUES ($1, ${placeholders}) RETURNING id`, values.slice(0, -1));
            await query(client, `INSERT INTO dbo.activitylogs (userid, action, entitytype, entityid) VALUES ($1, 'Created', $2, $3)`, [req.user.id, resource, id]);
            return result.rows[0]?.Id ?? id;
        });
        res.status(201).json({ id: created });
    }
    catch (error) {
        if (isUniqueViolation(error)) {
            res.status(409).json({ error: 'Mã hoặc thông tin đã tồn tại.' });
            return;
        }
        next(error);
    }
});
wmsRouter.patch('/catalog/:resource/:id', authorize('Admin', 'WarehouseManager'), async (req, res, next) => {
    const resource = routeParam(req.params.resource);
    const id = uuidSchema.safeParse(routeParam(req.params.id));
    if (!isCatalogName(resource) || !id.success) {
        res.status(400).json({ error: 'Danh mục hoặc mã bản ghi không hợp lệ.' });
        return;
    }
    if (!canManageCatalog(req.user.role, resource)) {
        res.status(403).json({ error: 'Tài khoản không có quyền cập nhật mục này.' });
        return;
    }
    if (resource === 'warehouses' && req.user.role === 'WarehouseManager' && id.data !== req.user.warehouseId) {
        res.status(403).json({ error: 'Chỉ được quản lý kho được gán cho tài khoản.' });
        return;
    }
    const definition = catalogDefinitions[resource];
    const fields = catalogPatchSchemas[resource].extend({ isActive: z.boolean().optional() }).partial().safeParse(req.body);
    if (!fields.success || Object.keys(req.body).length === 0) {
        res.status(400).json({ error: 'Thông tin cập nhật không hợp lệ.' });
        return;
    }
    if (resource === 'warehouses' && req.user.role === 'WarehouseManager' && fields.data.isActive !== undefined) {
        res.status(403).json({ error: 'Chỉ quản trị viên mới có thể ngừng hoặc kích hoạt kho.' });
        return;
    }
    const values = [id.data];
    const updates = [];
    const patch = fields.data;
    for (const [field, column] of Object.entries(definition.fields)) {
        if (Object.hasOwn(fields.data, field)) {
            values.push(patch[field] ?? null);
            updates.push(`${column} = $${values.length}`);
        }
    }
    if (fields.data.isActive !== undefined) {
        values.push(fields.data.isActive);
        updates.push(`isactive = $${values.length}`);
    }
    if (updates.length === 0) {
        res.status(400).json({ error: 'Không có trường nào để cập nhật.' });
        return;
    }
    try {
        const updated = await withTransaction(async (client) => {
            const result = await query(client, `UPDATE dbo.${definition.table} SET ${updates.join(', ')} WHERE id = $1 RETURNING id`, values);
            if (result.rowCount === 0)
                return false;
            await query(client, `INSERT INTO dbo.activitylogs (userid, action, entitytype, entityid) VALUES ($1, 'Updated', $2, $3)`, [req.user.id, resource, id.data]);
            return true;
        });
        if (!updated) {
            res.status(404).json({ error: 'Không tìm thấy mục cần cập nhật.' });
            return;
        }
        res.json({ updated: true });
    }
    catch (error) {
        if (isUniqueViolation(error)) {
            res.status(409).json({ error: 'Mã hoặc thông tin đã tồn tại.' });
            return;
        }
        next(error);
    }
});
wmsRouter.get('/inventory', async (req, res, next) => {
    try {
        const result = await query(getPool(), `
      SELECT i.warehouseid, w.name AS warehousename, i.productid, p.sku, p.name AS productname,
        c.name AS categoryname, p.unit, i.quantity, p.minimumstock, p.unitcost,
        i.quantity * p.unitcost AS stockvalue, i.updatedat,
        CASE WHEN i.quantity = 0 THEN 'OutOfStock'
          WHEN i.quantity < p.minimumstock THEN 'LowStock' ELSE 'Available' END AS stockstatus
      FROM dbo.inventory i
      JOIN dbo.warehouses w ON w.id = i.warehouseid
      JOIN dbo.products p ON p.id = i.productid
      LEFT JOIN dbo.categories c ON c.id = p.categoryid
      WHERE $1::uuid IS NULL OR i.warehouseid = $1::uuid
      ORDER BY p.name`, [req.user?.warehouseId ?? null]);
        const data = result.rows;
        res.json({
            data: canSeeFinancialData(req.user.role)
                ? data
                : data.map(({ UnitCost: _unitCost, StockValue: _stockValue, ...row }) => row),
        });
    }
    catch (error) {
        next(error);
    }
});
wmsRouter.get('/documents/:id', async (req, res, next) => {
    if (!canViewDocuments(req.user.role)) {
        res.status(403).json({ error: 'Tài khoản không có quyền xem chứng từ.' });
        return;
    }
    const id = uuidSchema.safeParse(routeParam(req.params.id));
    if (!id.success) {
        res.status(400).json({ error: 'Mã chứng từ không hợp lệ.' });
        return;
    }
    try {
        const result = await query(getPool(), `
      SELECT d.id, d.documentnumber, d.type, d.status, d.reason, d.notes, d.createdat,
        sw.name AS sourcewarehouse, dw.name AS destinationwarehouse, u.displayname AS createdby,
        d.reviewreason, reviewer.displayname AS reviewedby,
        COALESCE((
          SELECT json_agg(json_build_object(
            'ProductId', l.productid, 'Sku', p.sku, 'Name', p.name,
            'Quantity', l.quantity, 'UnitCost', l.unitcost, 'Unit', p.unit
          ))
          FROM dbo.documentlines l JOIN dbo.products p ON p.id = l.productid
          WHERE l.documentid = d.id
        ), '[]'::json) AS lines
      FROM dbo.documents d
      LEFT JOIN dbo.warehouses sw ON sw.id = d.sourcewarehouseid
      LEFT JOIN dbo.warehouses dw ON dw.id = d.destinationwarehouseid
      JOIN dbo.users u ON u.id = d.createdby
      LEFT JOIN dbo.users reviewer ON reviewer.id = d.reviewedby
      WHERE d.id = $1
        AND ($2::uuid IS NULL OR d.sourcewarehouseid = $2::uuid OR d.destinationwarehouseid = $2::uuid)
        AND (NOT $3::boolean OR d.type IN ('Inbound', 'Outbound'))`, [id.data, req.user?.warehouseId ?? null, req.user.role === 'WarehouseStaff']);
        const row = result.rows[0];
        if (!row) {
            res.status(404).json({ error: 'Không tìm thấy chứng từ.' });
            return;
        }
        res.json({
            ...row,
            Lines: req.user.role === 'WarehouseStaff'
                ? row.Lines.map(({ UnitCost: _unitCost, ...line }) => line)
                : row.Lines,
        });
    }
    catch (error) {
        next(error);
    }
});
wmsRouter.get('/reports/stock', requireReportAccess, async (req, res, next) => {
    try {
        const result = await query(getPool(), `
      SELECT w.code AS warehousecode, w.name AS warehouse, p.sku, p.name AS product,
        c.name AS category, p.unit, i.quantity, p.minimumstock, p.unitcost,
        i.quantity * p.unitcost AS stockvalue,
        CASE WHEN i.quantity = 0 THEN 'Hết hàng'
          WHEN i.quantity < p.minimumstock THEN 'Sắp hết' ELSE 'Còn hàng' END AS status
      FROM dbo.inventory i
      JOIN dbo.warehouses w ON w.id = i.warehouseid
      JOIN dbo.products p ON p.id = i.productid
      LEFT JOIN dbo.categories c ON c.id = p.categoryid
      WHERE $1::uuid IS NULL OR i.warehouseid = $1::uuid
      ORDER BY w.name, p.name`, [req.user?.warehouseId ?? null]);
        res.json({ data: result.rows });
    }
    catch (error) {
        next(error);
    }
});
wmsRouter.get('/reports/movements', requireReportAccess, async (req, res, next) => {
    const days = z.coerce.number().int().min(1).max(365).default(30).safeParse(req.query.days);
    if (!days.success) {
        res.status(400).json({ error: 'Khoảng thời gian phải từ 1 đến 365 ngày.' });
        return;
    }
    try {
        const result = await query(getPool(), `
      SELECT d.documentnumber, d.type, d.status, d.reason, d.createdat,
        u.displayname AS performedby, w.name AS warehouse, p.sku, p.name AS product,
        sm.quantitydelta, p.unit
      FROM dbo.stockmovements sm
      JOIN dbo.documents d ON d.id = sm.documentid
      JOIN dbo.warehouses w ON w.id = sm.warehouseid
      JOIN dbo.products p ON p.id = sm.productid
      JOIN dbo.users u ON u.id = sm.createdby
      WHERE sm.createdat >= CURRENT_TIMESTAMP - ($1::int * INTERVAL '1 day')
        AND ($2::uuid IS NULL OR sm.warehouseid = $2::uuid)
      ORDER BY sm.createdat DESC`, [days.data, req.user?.warehouseId ?? null]);
        res.json({ data: result.rows });
    }
    catch (error) {
        next(error);
    }
});
wmsRouter.get('/activity', authorize('Admin', 'WarehouseManager'), async (req, res, next) => {
    try {
        const result = await query(getPool(), `
      SELECT a.id, a.action, a.entitytype, a.entityid, a.details, a.createdat,
        u.displayname, u.email
      FROM dbo.activitylogs a JOIN dbo.users u ON u.id = a.userid
      WHERE $1::boolean OR u.warehouseid = $2::uuid
      ORDER BY a.createdat DESC LIMIT 500`, [req.user?.role === 'Admin', req.user?.warehouseId ?? null]);
        res.json({ data: result.rows });
    }
    catch (error) {
        next(error);
    }
});
