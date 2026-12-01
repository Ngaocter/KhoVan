import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { closePool, getPool, query } from './db.js';
const credentials = z.object({
    email: z.string().email().max(254),
    password: z.string().min(14).max(128),
    name: z.string().trim().min(1).max(150),
});
async function main() {
    const parsed = credentials.safeParse({
        email: process.env.BOOTSTRAP_ADMIN_EMAIL,
        password: process.env.BOOTSTRAP_ADMIN_PASSWORD,
        name: process.env.BOOTSTRAP_ADMIN_NAME,
    });
    if (!parsed.success) {
        throw new Error('Set BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_PASSWORD (at least 14 characters), and BOOTSTRAP_ADMIN_NAME');
    }
    try {
        const passwordHash = await bcrypt.hash(parsed.data.password, 12);
        await query(getPool(), `INSERT INTO dbo.users (email, displayname, passwordhash, role)
       VALUES ($1, $2, $3, 'Admin')`, [parsed.data.email.toLowerCase(), parsed.data.name, passwordHash]);
        console.log(`Administrator created: ${parsed.data.email}`);
    }
    finally {
        await closePool();
    }
}
main().catch((error) => {
    console.error('Unable to create administrator', error);
    process.exitCode = 1;
});
