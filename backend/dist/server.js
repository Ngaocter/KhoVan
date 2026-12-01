import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import { authenticate, authorize, roles, signToken } from './auth.js';
import { getPool, query, withTransaction } from './db.js';
import { documentSchema } from './documents.js';
import { uuidSchema } from './ids.js';
import { createPasswordResetToken, hashPasswordResetToken, passwordResetConfirmationSchema, passwordResetRequestSchema, } from './password-reset.js';
import { changePasswordSchema, createUserSchema } from './users.js';
import { isUploadedProductImageKey, productImageDirectory } from './product-images.js';
import { getProductImageUrl } from './product-image-storage.js';
import { canManageAccount, canCreateDocument, canSeeFinancialData } from './permissions.js';
import { wmsRouter } from './wms.js';
const app = express();
const port = Number(process.env.PORT ?? 4000);
const passwordResetRequestLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Quá nhiều yêu cầu. Vui lòng thử lại sau 15 phút.' },
});
const passwordResetConfirmLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Quá nhiều lần thử. Vui lòng thử lại sau 15 phút.' },
});
function getPasswordResetMailConfig() {
    const host = process.env.SMTP_HOST?.trim();
    const from = process.env.MAIL_FROM?.trim();
    const baseUrl = process.env.APP_BASE_URL?.trim();
    const port = Number(process.env.SMTP_PORT ?? 587);
    const secure = process.env.SMTP_SECURE === 'true';
    const username = process.env.SMTP_USER;
    const password = process.env.SMTP_PASSWORD;
    if (!host || !from || !baseUrl || !Number.isInteger(port) || port < 1 || port > 65535 ||
        Boolean(username) !== Boolean(password)) {
        throw new Error('Password reset email is not configured correctly');
    }
    const appUrl = new URL(baseUrl);
    if (!['http:', 'https:'].includes(appUrl.protocol) ||
        (process.env.NODE_ENV === 'production' && appUrl.protocol !== 'https:')) {
        throw new Error('APP_BASE_URL must use HTTPS in production');
    }
    const transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        ...(!secure ? { requireTLS: true } : {}),
        ...(username && password ? { auth: { user: username, pass: password } } : {}),
    });
    return { transporter, from, appUrl };
}
app.disable('x-powered-by');
app.use(helmet({ referrerPolicy: { policy: 'no-referrer' } }));
app.use(cors({
    origin: process.env.CORS_ORIGIN?.split(',').map((origin) => origin.trim()) ?? 'http://localhost:5173',
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '100kb' }));
app.use('/uploads/products', express.static(productImageDirectory, {
    dotfiles: 'deny',
    fallthrough: true,
    index: false,
    maxAge: '1d',
}));
app.get('/api/uploads/products/:imageKey', async (req, res, next) => {
    const imageKey = req.params.imageKey;
    if (typeof imageKey !== 'string' || !isUploadedProductImageKey(imageKey)) {
        res.status(404).json({ error: 'Không tìm thấy ảnh sản phẩm.' });
        return;
    }
    try {
        const imageUrl = await getProductImageUrl(imageKey);
        if (!imageUrl) {
            res.status(404).json({ error: 'Không tìm thấy ảnh sản phẩm.' });
            return;
        }
        res.redirect(302, imageUrl);
    }
    catch (error) {
        next(error);
    }
});
app.use('/api/wms', wmsRouter);
app.get('/api/health', async (_req, res, next) => {
    try {
        await query(getPool(), 'SELECT 1 AS ok');
        res.json({ status: 'ok', database: 'connected' });
    }
    catch (error) {
        console.error('Health check could not reach PostgreSQL', error);
        res.status(503).json({ status: 'unavailable', database: 'unavailable' });
    }
});
app.get('/api/auth/me', authenticate, async (req, res, next) => {
    try {
        const result = await query(getPool(), `
      SELECT id, email, displayname
      FROM dbo.users
      WHERE id = $1 AND isactive = true`, [req.user.id]);
        const user = result.rows[0];
        if (!user) {
            res.status(401).json({ error: 'Session is no longer valid' });
            return;
        }
        res.json({
            user: {
                id: user.Id,
                email: user.Email,
                displayName: user.DisplayName,
                role: req.user.role,
                warehouseId: req.user.warehouseId,
            },
        });
    }
    catch (error) {
        next(error);
    }
});
app.post('/api/auth/login', async (req, res, next) => {
    const parsed = z.object({
        email: z.string().email().max(254),
        password: z.string().min(1).max(128),
    }).safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: 'Invalid email or password format' });
        return;
    }
    try {
        const result = await query(getPool(), `
      SELECT id, passwordhash, role, warehouseid, isactive, tokenversion
      FROM dbo.users WHERE email = $1 LIMIT 1`, [parsed.data.email.toLowerCase()]);
        const user = result.rows[0];
        if (!user || !user.IsActive || !roles.includes(user.Role) || !(await bcrypt.compare(parsed.data.password, user.PasswordHash))) {
            res.status(401).json({ error: 'Email or password is incorrect' });
            return;
        }
        await withTransaction(async (client) => {
            await query(client, 'UPDATE dbo.users SET lastloginat = CURRENT_TIMESTAMP WHERE id = $1', [user.Id]);
            await query(client, `
        INSERT INTO dbo.activitylogs (userid, action, entitytype, entityid)
        VALUES ($1, 'Login', 'User', $1)`, [user.Id]);
        });
        const token = signToken({
            sub: user.Id,
            role: user.Role,
            warehouseId: user.WarehouseId,
            tokenVersion: Number(user.TokenVersion),
        });
        res.json({ token, user: { id: user.Id, role: user.Role, warehouseId: user.WarehouseId } });
    }
    catch (error) {
        next(error);
    }
});
app.patch('/api/auth/password', authenticate, async (req, res, next) => {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: 'Mật khẩu mới không đáp ứng yêu cầu hoặc trùng mật khẩu hiện tại.' });
        return;
    }
    try {
        const userResult = await query(getPool(), 'SELECT passwordhash FROM dbo.users WHERE id = $1 AND isactive = true', [req.user.id]);
        const user = userResult.rows[0];
        if (!user || !(await bcrypt.compare(parsed.data.currentPassword, user.PasswordHash))) {
            res.status(400).json({ error: 'Mật khẩu hiện tại không chính xác.' });
            return;
        }
        const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
        const changedUser = await withTransaction(async (client) => {
            const result = await query(client, `
        UPDATE dbo.users SET passwordhash = $1, tokenversion = tokenversion + 1
        WHERE id = $2 AND isactive = true RETURNING tokenversion`, [passwordHash, req.user.id]);
            if (!result.rows[0])
                throw new Error('Active account not found during password change');
            await query(client, `
        INSERT INTO dbo.activitylogs (userid, action, entitytype, entityid)
        VALUES ($1, 'PasswordChanged', 'User', $1)`, [req.user.id]);
            return result.rows[0];
        });
        const token = signToken({
            sub: req.user.id,
            role: req.user.role,
            warehouseId: req.user.warehouseId,
            tokenVersion: Number(changedUser.TokenVersion),
        });
        res.json({ changed: true, token });
    }
    catch (error) {
        next(error);
    }
});
app.post('/api/auth/password-reset', passwordResetRequestLimiter, async (req, res, next) => {
    const parsed = passwordResetRequestSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: 'Vui lòng nhập địa chỉ email hợp lệ.' });
        return;
    }
    let mail;
    try {
        mail = getPasswordResetMailConfig();
    }
    catch (error) {
        console.error('Password reset email configuration is invalid', error);
        res.status(503).json({ error: 'Chức năng khôi phục mật khẩu chưa được cấu hình.' });
        return;
    }
    try {
        const user = await withTransaction(async (client) => {
            const userResult = await query(client, 'SELECT id, email FROM dbo.users WHERE email = $1 AND isactive = true', [parsed.data.email]);
            const candidate = userResult.rows[0];
            if (!candidate)
                return undefined;
            const reset = createPasswordResetToken();
            const tokenId = randomUUID();
            await query(client, `
        UPDATE dbo.passwordresettokens SET usedat = CURRENT_TIMESTAMP
        WHERE userid = $1 AND usedat IS NULL`, [candidate.Id]);
            await query(client, `
        INSERT INTO dbo.passwordresettokens (id, userid, tokenhash, expiresat)
        VALUES ($1, $2, $3, CURRENT_TIMESTAMP + INTERVAL '30 minutes')`, [tokenId, candidate.Id, reset.tokenHash]);
            return { user: candidate, token: reset.token };
        });
        if (user) {
            const resetUrl = new URL('/', mail.appUrl);
            resetUrl.searchParams.set('resetToken', user.token);
            try {
                await mail.transporter.sendMail({
                    from: mail.from,
                    to: user.user.Email,
                    subject: 'Khôi phục mật khẩu KhoVận',
                    text: `Mở liên kết sau để đặt lại mật khẩu (liên kết hết hạn sau 30 phút):\n\n${resetUrl.toString()}\n\nNếu bạn không yêu cầu, hãy bỏ qua email này.`,
                });
            }
            catch (mailError) {
                console.error('Password reset email delivery failed', {
                    code: typeof mailError === 'object' && mailError !== null && 'code' in mailError
                        ? String(mailError.code)
                        : 'unknown',
                });
            }
        }
        res.status(202).json({ message: 'Nếu tài khoản đang hoạt động tồn tại, hướng dẫn sẽ được gửi qua email.' });
    }
    catch (error) {
        next(error);
    }
});
app.post('/api/auth/password-reset/confirm', passwordResetConfirmLimiter, async (req, res, next) => {
    const parsed = passwordResetConfirmationSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: 'Mã khôi phục hoặc mật khẩu mới không hợp lệ.' });
        return;
    }
    try {
        const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
        const reset = await withTransaction(async (client) => {
            const tokenHash = hashPasswordResetToken(parsed.data.token);
            const candidateResult = await query(client, `
        SELECT userid FROM dbo.passwordresettokens
        WHERE tokenhash = $1 FOR UPDATE`, [tokenHash]);
            const candidate = candidateResult.rows[0];
            if (!candidate)
                return false;
            const accountResult = await query(client, `
        SELECT id FROM dbo.users WHERE id = $1 AND isactive = true FOR UPDATE`, [candidate.UserId]);
            if (accountResult.rowCount === 0)
                return false;
            const resetResult = await query(client, `
        SELECT id FROM dbo.passwordresettokens
        WHERE tokenhash = $1 AND userid = $2 AND usedat IS NULL
          AND expiresat > CURRENT_TIMESTAMP FOR UPDATE`, [tokenHash, candidate.UserId]);
            if (resetResult.rowCount === 0)
                return false;
            const changed = await query(client, `
        UPDATE dbo.users SET passwordhash = $1, tokenversion = tokenversion + 1
        WHERE id = $2 AND isactive = true RETURNING id`, [passwordHash, candidate.UserId]);
            if (changed.rowCount === 0)
                return false;
            await query(client, `
        UPDATE dbo.passwordresettokens SET usedat = CURRENT_TIMESTAMP
        WHERE userid = $1 AND usedat IS NULL`, [candidate.UserId]);
            await query(client, `
        INSERT INTO dbo.activitylogs (userid, action, entitytype, entityid)
        VALUES ($1, 'PasswordReset', 'User', $1)`, [candidate.UserId]);
            return true;
        });
        if (!reset) {
            res.status(400).json({ error: 'Liên kết khôi phục không hợp lệ hoặc đã hết hạn.' });
            return;
        }
        res.json({ reset: true });
    }
    catch (error) {
        next(error);
    }
});
app.get('/api/warehouses', authenticate, async (req, res, next) => {
    try {
        const result = await query(getPool(), `
      SELECT id, code, name FROM dbo.warehouses
      WHERE isactive = true AND ($1::uuid IS NULL OR id = $1::uuid)
      ORDER BY name`, [req.user?.warehouseId ?? null]);
        res.json({ data: result.rows });
    }
    catch (error) {
        next(error);
    }
});
app.get('/api/users', authenticate, authorize('Admin', 'WarehouseManager'), async (req, res, next) => {
    try {
        const result = await query(getPool(), `
      SELECT u.id, u.email, u.displayname, u.role, u.warehouseid, w.name AS warehousename,
        u.isactive, u.lastloginat, u.createdat
      FROM dbo.users u
      LEFT JOIN dbo.warehouses w ON w.id = u.warehouseid
      WHERE $1::boolean OR (u.role = 'WarehouseStaff' AND u.warehouseid = $2::uuid)
      ORDER BY u.displayname`, [req.user.role === 'Admin', req.user.warehouseId]);
        res.json({ data: result.rows });
    }
    catch (error) {
        next(error);
    }
});
app.post('/api/users', authenticate, authorize('Admin', 'WarehouseManager'), async (req, res, next) => {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const field = issue?.path[0];
        let message = 'Thông tin tài khoản chưa hợp lệ.';
        if (field === 'email')
            message = 'Vui lòng nhập địa chỉ email hợp lệ.';
        if (field === 'displayName')
            message = 'Họ tên phải có ít nhất 2 ký tự.';
        if (field === 'warehouseId' && issue) {
            if (issue.message.includes('required'))
                message = 'Vui lòng chọn kho cho nhân viên kho hoặc quản lý kho.';
            else if (issue.message.includes('Only warehouse roles'))
                message = 'Vai trò này không được gán kho.';
            else
                message = 'Mã kho không hợp lệ.';
        }
        if (field === 'password' && issue) {
            if (issue.code === 'too_small')
                message = 'Mật khẩu phải có ít nhất 12 ký tự.';
            else if (issue.code === 'too_big')
                message = 'Mật khẩu không được dài quá 128 ký tự.';
            else if (issue.message.includes('lowercase'))
                message = 'Mật khẩu cần có ít nhất một chữ thường.';
            else if (issue.message.includes('uppercase'))
                message = 'Mật khẩu cần có ít nhất một chữ hoa.';
            else if (issue.message.includes('number'))
                message = 'Mật khẩu cần có ít nhất một chữ số.';
            else if (issue.message.includes('symbol'))
                message = 'Mật khẩu cần có ít nhất một ký hiệu.';
        }
        res.status(400).json({ error: message, details: parsed.error.flatten() });
        return;
    }
    if (!canManageAccount(req.user.role, req.user.warehouseId, parsed.data.role, parsed.data.warehouseId ?? null)) {
        res.status(403).json({ error: 'Chỉ quản trị viên mới có thể tạo vai trò này hoặc gán tài khoản sang kho khác.' });
        return;
    }
    try {
        const id = randomUUID();
        const passwordHash = await bcrypt.hash(parsed.data.password, 12);
        if (parsed.data.warehouseId) {
            const warehouse = await query(getPool(), 'SELECT id FROM dbo.warehouses WHERE id = $1 AND isactive = true', [parsed.data.warehouseId]);
            if (warehouse.rowCount === 0) {
                res.status(400).json({ error: 'Selected warehouse does not exist or is inactive' });
                return;
            }
        }
        await withTransaction(async (client) => {
            await query(client, `
        INSERT INTO dbo.users (id, email, displayname, passwordhash, role, warehouseid)
        VALUES ($1, $2, $3, $4, $5, $6)`, [id, parsed.data.email.toLowerCase(), parsed.data.displayName, passwordHash,
                parsed.data.role, parsed.data.warehouseId ?? null]);
            await query(client, `
        INSERT INTO dbo.activitylogs (userid, action, entitytype, entityid, details)
        VALUES ($1, 'UserCreated', 'User', $2, $3)`, [req.user.id, id, parsed.data.email.toLowerCase()]);
        });
        res.status(201).json({
            user: {
                id,
                email: parsed.data.email.toLowerCase(),
                displayName: parsed.data.displayName,
                role: parsed.data.role,
                warehouseId: parsed.data.warehouseId ?? null,
            },
        });
    }
    catch (error) {
        if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
            res.status(409).json({ error: 'An account with this email already exists' });
            return;
        }
        next(error);
    }
});
app.patch('/api/users/:id', authenticate, authorize('Admin', 'WarehouseManager'), async (req, res, next) => {
    const id = uuidSchema.safeParse(req.params.id);
    const input = z.object({ isActive: z.boolean() }).strict().safeParse(req.body);
    if (!id.success || !input.success) {
        res.status(400).json({ error: 'Mã tài khoản hoặc trạng thái không hợp lệ.' });
        return;
    }
    if (id.data === req.user.id && !input.data.isActive) {
        res.status(409).json({ error: 'Không thể ngừng tài khoản đang đăng nhập.' });
        return;
    }
    try {
        const outcome = await withTransaction(async (client) => {
            const targetResult = await query(client, `
        SELECT id, role, warehouseid, isactive FROM dbo.users WHERE id = $1 FOR UPDATE`, [id.data]);
            const target = targetResult.rows[0];
            if (!target)
                return { status: 404 };
            if (!canManageAccount(req.user.role, req.user.warehouseId, target.Role, target.WarehouseId)) {
                return { status: 403 };
            }
            if (target.IsActive === input.data.isActive) {
                return { status: 200, updated: false, isActive: target.IsActive };
            }
            if (target.Role === 'Admin' && !input.data.isActive) {
                const admins = await query(client, `
          SELECT COUNT(*)::int AS activeadmins FROM dbo.users
          WHERE role = 'Admin' AND isactive = true`);
                if (Number(admins.rows[0]?.ActiveAdmins ?? 0) <= 1)
                    return { status: 409 };
            }
            await query(client, `
        UPDATE dbo.users SET isactive = $1, tokenversion = tokenversion + 1 WHERE id = $2`, [input.data.isActive, id.data]);
            await query(client, `
        INSERT INTO dbo.activitylogs (userid, action, entitytype, entityid, details)
        VALUES ($1, 'UserStatusChanged', 'User', $2, $3)`, [req.user.id, id.data, input.data.isActive ? 'Account activated' : 'Account deactivated']);
            return { status: 200, updated: true, isActive: input.data.isActive };
        }, 'SERIALIZABLE');
        if (outcome.status === 404) {
            res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
        }
        else if (outcome.status === 403) {
            res.status(403).json({ error: 'Chỉ được quản lý nhân viên kho trong kho được gán cho tài khoản.' });
        }
        else if (outcome.status === 409) {
            res.status(409).json({ error: 'Không thể ngừng quản trị viên đang hoạt động cuối cùng.' });
        }
        else {
            res.json({ updated: outcome.updated, isActive: outcome.isActive });
        }
    }
    catch (error) {
        next(error);
    }
});
app.get('/api/dashboard/summary', authenticate, async (req, res, next) => {
    if ((req.user?.role === 'WarehouseManager' || req.user?.role === 'WarehouseStaff') && !req.user.warehouseId) {
        res.status(403).json({ error: 'Your account must be assigned to a warehouse' });
        return;
    }
    try {
        const result = await query(getPool(), `
      SELECT
        (SELECT COUNT(*)::int FROM dbo.products WHERE isactive = true) AS activeproducts,
        (SELECT COUNT(*)::int FROM dbo.warehouses WHERE isactive = true) AS activewarehouses,
        (SELECT COUNT(*)::int FROM dbo.documents WHERE status = 'PendingApproval'
          AND ($1::uuid IS NULL OR sourcewarehouseid = $1::uuid OR destinationwarehouseid = $1::uuid)) AS pendingdocuments,
        (SELECT COALESCE(SUM(i.quantity * p.unitcost), 0)
          FROM dbo.inventory i JOIN dbo.products p ON p.id = i.productid
          WHERE $1::uuid IS NULL OR i.warehouseid = $1::uuid) AS inventoryvalue`, [req.user?.warehouseId ?? null]);
        const summary = result.rows[0];
        if (summary && !canSeeFinancialData(req.user.role)) {
            const { inventoryValue: _inventoryValue, ...safeSummary } = summary;
            res.json(safeSummary);
            return;
        }
        res.json(summary);
    }
    catch (error) {
        next(error);
    }
});
app.get('/api/products', authenticate, async (req, res, next) => {
    const parsed = z.object({
        search: z.string().max(100).optional(),
        warehouseId: uuidSchema.optional(),
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(100).default(20),
    }).safeParse(req.query);
    if (!parsed.success) {
        res.status(400).json({ error: 'Invalid pagination or filter parameters' });
        return;
    }
    if ((req.user?.role === 'WarehouseManager' || req.user?.role === 'WarehouseStaff') && !req.user.warehouseId) {
        res.status(403).json({ error: 'Your account must be assigned to a warehouse' });
        return;
    }
    if (req.user?.warehouseId && parsed.data.warehouseId && req.user.warehouseId !== parsed.data.warehouseId) {
        res.status(403).json({ error: 'Requested warehouse is outside your assigned scope' });
        return;
    }
    try {
        const offset = (parsed.data.page - 1) * parsed.data.pageSize;
        const result = await query(getPool(), `
      SELECT p.id, p.sku, p.name, c.name AS category, p.unit, p.unitcost, p.minimumstock,
        COALESCE(i.quantity, 0) AS quantity, w.name AS warehouse
      FROM dbo.products p
      LEFT JOIN dbo.categories c ON c.id = p.categoryid
      LEFT JOIN dbo.inventory i ON i.productid = p.id
      LEFT JOIN dbo.warehouses w ON w.id = i.warehouseid
      WHERE p.isactive = true
        AND ($1::text IS NULL OR p.sku ILIKE $1 OR p.name ILIKE $1)
        AND ($2::uuid IS NULL OR i.warehouseid = $2::uuid)
      ORDER BY p.name OFFSET $3 LIMIT $4`, [parsed.data.search ? `%${parsed.data.search}%` : null,
            parsed.data.warehouseId ?? req.user?.warehouseId ?? null, offset, parsed.data.pageSize]);
        const data = result.rows;
        res.json({
            data: canSeeFinancialData(req.user.role)
                ? data
                : data.map(({ UnitCost: _unitCost, ...row }) => row),
            page: parsed.data.page,
            pageSize: parsed.data.pageSize,
        });
    }
    catch (error) {
        next(error);
    }
});
app.get('/api/documents', authenticate, authorize('Admin', 'WarehouseManager', 'WarehouseStaff', 'Accountant'), async (req, res, next) => {
    if ((req.user?.role === 'WarehouseManager' || req.user?.role === 'WarehouseStaff') && !req.user.warehouseId) {
        res.status(403).json({ error: 'Your account must be assigned to a warehouse' });
        return;
    }
    try {
        const result = await query(getPool(), `
      SELECT d.id, d.documentnumber, d.type, d.status, d.reason, d.createdat,
        sw.name AS sourcewarehouse, dw.name AS destinationwarehouse, u.displayname AS createdby
      FROM dbo.documents d
      LEFT JOIN dbo.warehouses sw ON sw.id = d.sourcewarehouseid
      LEFT JOIN dbo.warehouses dw ON dw.id = d.destinationwarehouseid
      JOIN dbo.users u ON u.id = d.createdby
      WHERE ($1::uuid IS NULL OR d.sourcewarehouseid = $1::uuid OR d.destinationwarehouseid = $1::uuid)
        AND (NOT $2::boolean OR d.type IN ('Inbound', 'Outbound'))
      ORDER BY d.createdat DESC LIMIT 100`, [req.user?.warehouseId ?? null, req.user.role === 'WarehouseStaff']);
        res.json({ data: result.rows });
    }
    catch (error) {
        next(error);
    }
});
app.post('/api/documents', authenticate, authorize('Admin', 'WarehouseManager', 'WarehouseStaff'), async (req, res, next) => {
    const parsed = documentSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: 'Invalid document', details: parsed.error.flatten() });
        return;
    }
    if (!canCreateDocument(req.user.role, parsed.data.type)) {
        res.status(403).json({ error: 'Tài khoản không có quyền tạo loại phiếu này.' });
        return;
    }
    if (req.user?.role === 'WarehouseStaff' || req.user?.role === 'WarehouseManager') {
        if (!req.user.warehouseId ||
            (parsed.data.sourceWarehouseId !== req.user.warehouseId && parsed.data.destinationWarehouseId !== req.user.warehouseId)) {
            res.status(403).json({ error: 'Document is outside your assigned warehouse' });
            return;
        }
    }
    const document = parsed.data;
    const id = randomUUID();
    try {
        const documentNumber = await withTransaction(async (client) => {
            const counterDate = new Date().toISOString().slice(0, 10);
            const counter = await query(client, `
        INSERT INTO dbo.documentcounters (documenttype, counterdate, lastvalue)
        VALUES ($1, $2::date, 1)
        ON CONFLICT (documenttype, counterdate)
        DO UPDATE SET lastvalue = dbo.documentcounters.lastvalue + 1
        RETURNING lastvalue`, [document.type, counterDate]);
            const prefixes = {
                Inbound: 'PN', Outbound: 'PX', Transfer: 'CK', Stocktake: 'KK',
            };
            const sequence = String(counter.rows[0]?.LastValue);
            const number = `${prefixes[document.type]}-${counterDate.replaceAll('-', '')}-${sequence.padStart(4, '0')}`;
            await query(client, `
        INSERT INTO dbo.documents (
          id, documentnumber, type, status, sourcewarehouseid, destinationwarehouseid,
          supplierid, customerid, reason, notes, createdby
        ) VALUES ($1, $2, $3, 'PendingApproval', $4, $5, $6, $7, $8, $9, $10)`, [id, number, document.type, document.sourceWarehouseId ?? null,
                document.destinationWarehouseId ?? null, document.supplierId ?? null,
                document.customerId ?? null, document.reason, document.notes ?? null, req.user.id]);
            for (const line of document.lines) {
                await query(client, `
          INSERT INTO dbo.documentlines (documentid, productid, quantity, unitcost)
          VALUES ($1, $2, $3, $4)`, [id, line.productId, line.quantity, line.unitCost ?? null]);
            }
            await query(client, `
        INSERT INTO dbo.activitylogs (userid, action, entitytype, entityid)
        VALUES ($1, 'DocumentCreated', $2, $3)`, [req.user.id, document.type, id]);
            return number;
        }, 'SERIALIZABLE');
        res.status(201).json({ id, documentNumber, status: 'PendingApproval' });
    }
    catch (error) {
        next(error);
    }
});
app.patch('/api/documents/:id/approve', authenticate, authorize('Admin', 'WarehouseManager'), async (req, res, next) => {
    const id = uuidSchema.safeParse(req.params.id);
    const input = z.object({ decision: z.enum(['approve', 'reject']), reason: z.string().trim().min(1).max(500) }).safeParse(req.body);
    if (!id.success || !input.success) {
        res.status(400).json({ error: 'A valid document id, decision, and reason are required' });
        return;
    }
    try {
        const outcome = await withTransaction(async (client) => {
            const documentResult = await query(client, `
      SELECT id, type, status, sourcewarehouseid, destinationwarehouseid
      FROM dbo.documents WHERE id = $1 FOR UPDATE`, [id.data]);
            const document = documentResult.rows[0];
            if (!document || document.Status !== 'PendingApproval') {
                return { status: 409 };
            }
            if ((req.user?.role === 'WarehouseManager' || req.user?.role === 'WarehouseStaff') &&
                (!req.user.warehouseId ||
                    (document.SourceWarehouseId !== req.user.warehouseId &&
                        document.DestinationWarehouseId !== req.user.warehouseId))) {
                return { status: 403 };
            }
            if (input.data.decision === 'approve' && (document.Type === 'Outbound' || document.Type === 'Transfer')) {
                const sourceWarehouse = document.SourceWarehouseId;
                if (!sourceWarehouse)
                    throw new Error('Source warehouse is missing from outbound document');
                const lines = await query(client, 'SELECT productid, quantity FROM dbo.documentlines WHERE documentid = $1', [document.Id]);
                for (const line of lines.rows) {
                    const stockResult = await query(client, `
          SELECT quantity FROM dbo.inventory
          WHERE warehouseid = $1 AND productid = $2 FOR UPDATE`, [sourceWarehouse, line.ProductId]);
                    const available = Number(stockResult.rows[0]?.Quantity ?? 0);
                    if (available < Number(line.Quantity)) {
                        return {
                            status: 409,
                            error: { error: 'Insufficient available stock', productId: line.ProductId, available, requested: line.Quantity },
                        };
                    }
                }
            }
            const status = input.data.decision === 'approve' ? 'Approved' : 'Rejected';
            await query(client, `
      UPDATE dbo.documents
      SET status = $1, reviewedby = $2, reviewedat = CURRENT_TIMESTAMP, reviewreason = $3
      WHERE id = $4`, [status, req.user.id, input.data.reason, document.Id]);
            await query(client, `
      INSERT INTO dbo.activitylogs (userid, action, entitytype, entityid, details)
      VALUES ($1, $2, 'Document', $3, $4)`, [req.user.id, status, document.Id, input.data.reason]);
            return { status: 200, id: document.Id, documentStatus: status };
        }, 'SERIALIZABLE');
        if (outcome.status === 403) {
            res.status(403).json({ error: 'Document is outside your assigned warehouse' });
            return;
        }
        if (outcome.status === 409) {
            res.status(409).json(outcome.error ?? { error: 'Document does not exist or is not awaiting approval' });
            return;
        }
        res.json({ id: outcome.id, status: outcome.documentStatus });
    }
    catch (error) {
        next(error);
    }
});
app.use((_req, res) => res.status(404).json({ error: 'Route not found' }));
app.use((error, _req, res, _next) => {
    if (typeof error === 'object' && error !== null && 'status' in error && error.status === 413) {
        res.status(413).json({ error: 'Ảnh vượt quá dung lượng tối đa 4 MB.' });
        return;
    }
    console.error('Request failed', error);
    res.status(500).json({ error: 'Internal server error' });
});
if (process.env.VERCEL !== '1') {
    app.listen(port, '0.0.0.0', () => {
        console.log(`WMS API listening on port ${port}`);
    });
}
export default app;
