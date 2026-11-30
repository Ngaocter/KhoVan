import { del, list, put } from '@vercel/blob'
import { mkdir, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { productImageDirectory } from './product-images.js'

const blobStoragePath = (imageKey: string) => `products/${imageKey}`

function hasBlobStorage(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN)
}

function requireVercelBlobStorage(): void {
  if (process.env.VERCEL === '1' && !hasBlobStorage()) {
    throw new Error('Vercel Blob storage is not configured')
  }
}

export async function saveProductImage(imageKey: string, contentType: string, data: Buffer): Promise<void> {
  requireVercelBlobStorage()
  if (hasBlobStorage()) {
    await put(blobStoragePath(imageKey), data, {
      access: 'public',
      addRandomSuffix: false,
      contentType,
    })
    return
  }

  await mkdir(productImageDirectory, { recursive: true })
  await writeFile(join(productImageDirectory, imageKey), data, { flag: 'wx' })
}

export async function deleteProductImage(imageKey: string): Promise<void> {
  requireVercelBlobStorage()
  if (hasBlobStorage()) {
    const pathname = blobStoragePath(imageKey)
    const { blobs } = await list({ prefix: pathname, limit: 1 })
    const blob = blobs.find((item) => item.pathname === pathname)
    if (!blob) {
      const error = new Error('Uploaded product image not found') as NodeJS.ErrnoException
      error.code = 'ENOENT'
      throw error
    }
    await del(blob.url)
    return
  }

  await unlink(join(productImageDirectory, imageKey))
}

export async function getProductImageUrl(imageKey: string): Promise<string | undefined> {
  requireVercelBlobStorage()
  if (!hasBlobStorage()) return undefined

  const pathname = blobStoragePath(imageKey)
  const { blobs } = await list({ prefix: pathname, limit: 1 })
  return blobs.find((item) => item.pathname === pathname)?.url
}
