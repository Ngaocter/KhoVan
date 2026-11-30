import assert from 'node:assert/strict'
import test from 'node:test'
import { strFromU8, unzipSync } from 'fflate'
import { createXlsxBytes } from '../src/xlsx.js'

test('creates an XLSX archive with filtered columns, escaped text, and numeric cells', () => {
  const bytes = createXlsxBytes(
    [{ Sku: 'SKU-1', Name: 'Sản phẩm & <mẫu>', Quantity: 4, Formula: '=1+1', Id: 'not-exported' }],
    [
      { key: 'Sku', label: 'Mã' },
      { key: 'Name', label: 'Tên sản phẩm' },
      { key: 'Quantity', label: 'Số lượng' },
      { key: 'Formula', label: 'Ghi chú' },
    ],
    'Tồn kho',
  )
  const archive = unzipSync(bytes)
  const workbook = strFromU8(archive['xl/workbook.xml']!)
  const sheet = strFromU8(archive['xl/worksheets/sheet1.xml']!)

  assert.ok(archive['[Content_Types].xml'])
  assert.match(workbook, /name="Tồn kho"/)
  assert.match(sheet, /autoFilter ref="A1:D2"/)
  assert.match(sheet, /pane ySplit="1"/)
  assert.match(sheet, /<v>4<\/v>/)
  assert.match(sheet, /Sản phẩm &amp; &lt;mẫu&gt;/)
  assert.match(sheet, /<t xml:space="preserve">=1\+1<\/t>/)
  assert.doesNotMatch(sheet, /not-exported/)
})

test('creates a valid empty workbook without invalid zero-width columns', () => {
  const archive = unzipSync(createXlsxBytes([], [], 'Báo cáo'))
  const sheet = strFromU8(archive['xl/worksheets/sheet1.xml']!)

  assert.match(sheet, /<dimension ref="A1:A1"\/>/)
  assert.doesNotMatch(sheet, /<cols><\/cols>/)
  assert.doesNotMatch(sheet, /<autoFilter/)
})
