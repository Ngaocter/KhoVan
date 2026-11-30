import { useCallback, useEffect, useMemo, useState } from 'react'
import { createXlsxBytes } from './xlsx'
import { apiUrl } from './api'
import {
  ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, Check, ChevronRight, Eye,
  ClipboardCheck, Download, FilePlus2, Package, PackageCheck, Pencil, Plus,
  RefreshCw, Search, ShieldCheck, Trash2, Upload, Warehouse, X,
} from 'lucide-react'
import productImage1 from '../../img/imgi_3_product-img-1.jpg'
import productImage2 from '../../img/imgi_4_product-img-2.jpg'
import productImage3 from '../../img/imgi_5_product-img-3.jpg'
import productImage4 from '../../img/imgi_6_product-img-4.jpg'
import productImage5 from '../../img/imgi_7_product-img-5.jpg'
import productImage6 from '../../img/imgi_18_product-img-6.jpg'
import productImage7 from '../../img/imgi_19_product-img-7.jpg'
import productImage8 from '../../img/imgi_20_product-img-8.jpg'
import productImage9 from '../../img/imgi_21_product-img-9.jpg'
import productImage10 from '../../img/imgi_22_product-img-10.jpg'
import productImage11 from '../../img/imgi_23_product-img-11.jpg'
import productImage12 from '../../img/imgi_24_product-img-12.jpg'
import productImage13 from '../../img/imgi_25_product-img-13.jpg'

export type WmsModuleKey =
  | 'products' | 'categories' | 'warehouses' | 'suppliers' | 'customers'
  | 'receiving' | 'shipping' | 'transfers' | 'stocktake' | 'inventory'
  | 'reports' | 'activity'

type DashboardProps = {
  token: string
  query: string
  role: string
  onNavigate: (key: WmsModuleKey) => void
}

type Props = {
  active: WmsModuleKey
  token: string
  role: string
  search: string
  onSearchChange: (value: string) => void
  onNotify: (message: string) => void
}

type Field = {
  key: string
  label: string
  type?: 'text' | 'email' | 'number' | 'select' | 'textarea' | 'image'
  required?: boolean
  options?: { value: string; label: string }[]
}

type Row = Record<string, unknown> & { Id?: string; IsActive?: boolean; Status?: string }

const productImages = [
  { key: 'imgi_3_product-img-1.jpg', label: 'Bhujia Sev', src: productImage1 },
  { key: 'imgi_4_product-img-2.jpg', label: 'Bánh quy NutriChoice', src: productImage2 },
  { key: 'imgi_5_product-img-3.jpg', label: 'Cadbury 5 Star Bites', src: productImage3 },
  { key: 'imgi_6_product-img-4.jpg', label: 'Khoai tây Lay’s', src: productImage4 },
  { key: 'imgi_7_product-img-5.jpg', label: 'Bắp rang Act II', src: productImage5 },
  { key: 'imgi_18_product-img-6.jpg', label: 'Sữa chua việt quất', src: productImage6 },
  { key: 'imgi_19_product-img-7.jpg', label: 'Phô mai lát', src: productImage7 },
  { key: 'imgi_20_product-img-8.jpg', label: 'Ngũ cốc Kellogg’s', src: productImage8 },
  { key: 'imgi_21_product-img-9.jpg', label: 'Bột bánh pancake', src: productImage9 },
  { key: 'imgi_22_product-img-10.jpg', label: 'Bơ Amul', src: productImage10 },
  { key: 'imgi_23_product-img-11.jpg', label: 'Cà phê Starbucks', src: productImage11 },
  { key: 'imgi_24_product-img-12.jpg', label: 'Cà chua nghiền', src: productImage12 },
  { key: 'imgi_25_product-img-13.jpg', label: 'Dứa tươi', src: productImage13 },
] as const

function productImageSource(imageKey: unknown): string | undefined {
  if (typeof imageKey !== 'string') return undefined
  return productImages.find((image) => image.key === imageKey)?.src ??
    (isUploadedProductImageKey(imageKey)
      ? apiUrl(`/uploads/products/${encodeURIComponent(imageKey)}`)
      : undefined)
}

function isUploadedProductImageKey(value: unknown): value is string {
  return typeof value === 'string' && /^upload_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp)$/.test(value)
}

const moduleLabels: Record<WmsModuleKey, string> = {
  products: 'Sản phẩm', categories: 'Danh mục', warehouses: 'Kho hàng',
  suppliers: 'Nhà cung cấp', customers: 'Khách hàng', receiving: 'Phiếu nhập',
  shipping: 'Phiếu xuất', transfers: 'Chuyển kho', stocktake: 'Kiểm kê',
  inventory: 'Tồn kho', reports: 'Báo cáo', activity: 'Nhật ký hoạt động',
}

const catalogKeys: Partial<Record<WmsModuleKey, string>> = {
  products: 'products', categories: 'categories', warehouses: 'warehouses',
  suppliers: 'suppliers', customers: 'customers',
}

const roleModuleAccess: Record<string, readonly WmsModuleKey[]> = {
  Admin: Object.keys(moduleLabels) as WmsModuleKey[],
  WarehouseManager: ['products', 'categories', 'warehouses', 'receiving', 'shipping', 'transfers', 'stocktake', 'inventory', 'reports', 'activity'],
  WarehouseStaff: ['products', 'warehouses', 'receiving', 'shipping', 'stocktake', 'inventory'],
  Accountant: ['products', 'warehouses', 'suppliers', 'receiving', 'shipping', 'inventory', 'reports'],
  Viewer: ['products', 'warehouses', 'inventory'],
}

function roleCanViewModule(role: string, active: WmsModuleKey): boolean {
  return roleModuleAccess[role]?.includes(active) ?? false
}

function roleCanManageCatalog(role: string, active: WmsModuleKey): boolean {
  return role === 'Admin' ||
    (role === 'WarehouseManager' && ['products', 'categories', 'warehouses'].includes(active))
}

function roleCanCreateCatalog(role: string, active: WmsModuleKey): boolean {
  return role === 'Admin' ||
    (role === 'WarehouseManager' && ['products', 'categories'].includes(active))
}

const roleCanApprove = (role: string) => role === 'Admin' || role === 'WarehouseManager'
function roleCanCreateDocs(role: string, active: WmsModuleKey): boolean {
  if (role === 'Admin' || role === 'WarehouseManager') return true
  return role === 'WarehouseStaff' && ['receiving', 'shipping', 'stocktake'].includes(active)
}
const roleCanViewActivity = (role: string) => role === 'Admin' || role === 'WarehouseManager'
const roleCanSeeFinancialData = (role: string) => role === 'Admin' || role === 'WarehouseManager' || role === 'Accountant'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isRow(value: unknown): value is Row {
  return isRecord(value)
}

function text(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Đang hoạt động' : 'Đã ngừng'
  if (typeof value === 'number') return new Intl.NumberFormat('vi-VN').format(value)
  if (typeof value === 'string' && !Number.isNaN(Date.parse(value)) && value.includes('T')) {
    return new Date(value).toLocaleString('vi-VN')
  }
  return String(value)
}

async function responseBody(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    throw new Error('Máy chủ trả về dữ liệu không hợp lệ.')
  }
}

function errorMessage(body: unknown, fallback: string): string {
  return isRecord(body) && typeof body.error === 'string' ? body.error : fallback
}

function csvDownload(rows: Row[], filename: string) {
  const keys = [...new Set(rows.flatMap((row) => Object.keys(row).filter((key) => key !== 'Id')))]
  const csv = [keys, ...rows.map((row) => keys.map((key) => row[key]))]
    .map((row) => row.map((value) => {
      const raw = String(value ?? '')
      const safe = /^[\u0000-\u0020]*[=+\-@]/.test(raw) ? `'${raw}` : raw
      return `"${safe.replaceAll('"', '""')}"`
    }).join(','))
    .join('\r\n')
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function xlsxDownload(rows: Row[], filename: string, sheetName: string) {
  const keys = [...new Set(rows.flatMap((row) => Object.keys(row).filter((key) => key !== 'Id')))]
  const bytes = createXlsxBytes(rows, keys.map((key) => ({ key, label: heading(key) })), sheetName)
  const blobBytes = new Uint8Array(bytes.length)
  blobBytes.set(bytes)
  const blob = new Blob([blobBytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function getCatalogFields(
  active: WmsModuleKey,
  categories: Row[],
): Field[] {
  if (active === 'categories') return [
    { key: 'code', label: 'Mã danh mục', required: true },
    { key: 'name', label: 'Tên danh mục', required: true },
    { key: 'parentId', label: 'Danh mục cha', type: 'select', options: [{ value: '', label: 'Không có' }, ...categories.map((row) => ({ value: String(row.Id), label: String(row.Name) }))] },
  ]
  if (active === 'warehouses') return [
    { key: 'code', label: 'Mã kho', required: true },
    { key: 'name', label: 'Tên kho', required: true },
    { key: 'address', label: 'Địa chỉ', type: 'textarea' },
  ]
  if (active === 'products') return [
    { key: 'sku', label: 'Mã sản phẩm', required: true },
    { key: 'name', label: 'Tên sản phẩm', required: true },
    { key: 'imageKey', label: 'Ảnh sản phẩm', type: 'image' },
    { key: 'categoryId', label: 'Danh mục', type: 'select', options: [{ value: '', label: 'Chưa phân loại' }, ...categories.map((row) => ({ value: String(row.Id), label: String(row.Name) }))] },
    { key: 'unit', label: 'Đơn vị tính', required: true },
    { key: 'unitCost', label: 'Giá vốn', type: 'number', required: true },
    { key: 'minimumStock', label: 'Tồn tối thiểu', type: 'number', required: true },
  ]
  return [
    { key: 'code', label: 'Mã đối tác', required: true },
    { key: 'name', label: active === 'suppliers' ? 'Tên nhà cung cấp' : 'Tên khách hàng', required: true },
    { key: 'taxCode', label: 'Mã số thuế' },
    { key: 'contactName', label: 'Người liên hệ' },
    { key: 'phone', label: 'Số điện thoại' },
    { key: 'email', label: 'Email', type: 'email' },
    { key: 'address', label: 'Địa chỉ', type: 'textarea' },
  ]
}

function catalogColumns(active: WmsModuleKey, rows: Row[]): string[] {
  if (active === 'products') return ['ImageKey', 'Sku', 'Name', 'CategoryName', 'Unit', 'UnitCost', 'MinimumStock', 'Quantity', 'IsActive']
  if (active === 'categories') return ['Code', 'Name', 'ParentName', 'IsActive']
  if (active === 'warehouses') return ['Code', 'Name', 'Address', 'IsActive']
  if (active === 'suppliers' || active === 'customers') return ['Code', 'Name', 'ContactName', 'Phone', 'Email', 'IsActive']
  return rows.length > 0 ? Object.keys(rows[0]).filter((key) => key !== 'Id') : []
}

function heading(key: string): string {
  const labels: Record<string, string> = {
    ImageKey: 'Ảnh', Sku: 'Mã', Code: 'Mã', Name: 'Tên', CategoryName: 'Danh mục',
    ParentName: 'Danh mục cha', Unit: 'Đơn vị', UnitCost: 'Giá vốn',
    MinimumStock: 'Tồn tối thiểu', Quantity: 'Số lượng', IsActive: 'Trạng thái',
    Address: 'Địa chỉ', TaxCode: 'Mã số thuế', ContactName: 'Người liên hệ',
    Phone: 'Điện thoại', Email: 'Email', WarehouseName: 'Kho',
    Warehouse: 'Kho', ProductName: 'Sản phẩm', Product: 'Sản phẩm',
    StockValue: 'Giá trị tồn', StockStatus: 'Tình trạng', Status: 'Trạng thái',
    DocumentNumber: 'Mã phiếu', Type: 'Loại', Reason: 'Lý do',
    CreatedAt: 'Ngày tạo', CreatedBy: 'Người tạo', PerformedBy: 'Người thực hiện',
    ReviewedBy: 'Người duyệt', Action: 'Thao tác', EntityType: 'Đối tượng',
    Details: 'Chi tiết', QuantityDelta: 'Biến động', ReviewedAt: 'Ngày duyệt',
    SourceWarehouse: 'Kho xuất', DestinationWarehouse: 'Kho nhận',
  }
  return labels[key] ?? key
}

function docTypeFor(active: WmsModuleKey): string {
  if (active === 'receiving') return 'Inbound'
  if (active === 'shipping') return 'Outbound'
  if (active === 'transfers') return 'Transfer'
  return 'Stocktake'
}

export function WmsDashboard({ token, query, role, onNavigate }: DashboardProps) {
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null)
  const [recent, setRecent] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const summaryResponse = await fetch(apiUrl('/api/dashboard/summary'), { headers })
      const summaryBody = await responseBody(summaryResponse)
      if (!summaryResponse.ok) throw new Error(errorMessage(summaryBody, 'Không thể tải tổng quan kho.'))
      if (!isRecord(summaryBody)) {
        throw new Error('Dữ liệu tổng quan không hợp lệ.')
      }
      setSummary(summaryBody)
      if (role === 'Viewer') {
        setRecent([])
      } else {
        const documentsResponse = await fetch(apiUrl('/api/documents'), { headers })
        const documentsBody = await responseBody(documentsResponse)
        if (!documentsResponse.ok) throw new Error(errorMessage(documentsBody, 'Không thể tải chứng từ gần đây.'))
        if (!isRecord(documentsBody) || !Array.isArray(documentsBody.data) || !documentsBody.data.every(isRow)) {
          throw new Error('Dữ liệu chứng từ gần đây không hợp lệ.')
        }
        setRecent(documentsBody.data.slice(0, 5))
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không thể tải tổng quan.')
    } finally {
      setLoading(false)
    }
  }, [headers, role])

  useEffect(() => { void load() }, [load])

  const pending = Number(summary?.pendingDocuments ?? 0)
  const filteredRecent = recent.filter((row) => Object.values(row).some((value) =>
    String(value ?? '').toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi')),
  ))
  const count = (value: unknown) => new Intl.NumberFormat('vi-VN').format(Number(value ?? 0))
  const money = (value: unknown) => `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(Number(value ?? 0))} ₫`

  return <>
    <div className="module-demo-notice"><strong>Dữ liệu trực tiếp:</strong> thống kê và chứng từ gần đây được tải từ SQL Server.</div>
    {error && <div className="employee-state employee-error"><strong>{error}</strong><button className="outline-button" onClick={() => void load()}>Thử lại</button></div>}
    <section className="metrics-grid live-metrics">
      <DashboardMetricCard title="Tổng sản phẩm" value={loading ? '…' : count(summary?.activeProducts)} caption="trong danh mục" icon={Package} color="violet" />
      {roleCanSeeFinancialData(role) && <DashboardMetricCard title="Giá trị tồn kho" value={loading ? '…' : money(summary?.inventoryValue)} caption="tồn hiện tại" icon={PackageCheck} color="blue" />}
      <DashboardMetricCard title="Phiếu chờ duyệt" value={loading ? '…' : count(pending)} caption="cần xử lý" icon={ClipboardCheck} color="amber" />
      <DashboardMetricCard title="Kho hoạt động" value={loading ? '…' : count(summary?.activeWarehouses)} caption="đang vận hành" icon={Warehouse} color="green" />
    </section>
    <div className="live-dashboard-grid">
      {role !== 'Viewer' && <section className="panel live-documents-panel">
        <div className="panel-heading"><div><h2>Chứng từ gần đây</h2><p>Trạng thái cập nhật từ hệ thống</p></div><button className="text-button" onClick={() => onNavigate('receiving')}>Xem phiếu <ChevronRight size={14} /></button></div>
        {loading ? <div className="employee-state">Đang tải chứng từ...</div> : filteredRecent.length === 0 ? <div className="employee-state">{query ? 'Không tìm thấy chứng từ phù hợp.' : 'Chưa có chứng từ nào.'}</div> :
          <div className="table-scroll"><table><thead><tr><th>MÃ PHIẾU</th><th>LOẠI</th><th>NGUỒN / ĐÍCH</th><th>NGƯỜI TẠO</th><th>TRẠNG THÁI</th></tr></thead><tbody>
            {filteredRecent.map((row) => <tr key={String(row.Id)}><td className="doc-code">{text(row.DocumentNumber)}</td><td><DocumentTypeCell value={row.Type} /></td><td>{[row.SourceWarehouse, row.DestinationWarehouse].filter(Boolean).map(text).join(' → ') || '—'}</td><td>{text(row.CreatedBy)}</td><td><StatusCell value={row.Status} /></td></tr>)}
          </tbody></table></div>}
      </section>}
      <section className="panel live-quick-panel">
        <div className="panel-heading"><div><h2>Thao tác kho</h2><p>Mở nhanh nghiệp vụ thường dùng</p></div></div>
        {roleCanCreateDocs(role, 'receiving') && <button onClick={() => onNavigate('receiving')}><span className="quick-action-icon inbound-action"><ArrowDownToLine size={17} /></span> Tạo phiếu nhập <ChevronRight size={15} /></button>}
        {roleCanCreateDocs(role, 'shipping') && <button onClick={() => onNavigate('shipping')}><span className="quick-action-icon outbound-action"><ArrowUpFromLine size={17} /></span> Tạo phiếu xuất <ChevronRight size={15} /></button>}
        {roleCanCreateDocs(role, 'transfers') && <button onClick={() => onNavigate('transfers')}><span className="quick-action-icon transfer-action"><ArrowLeftRight size={17} /></span> Chuyển kho <ChevronRight size={15} /></button>}
        {roleCanCreateDocs(role, 'stocktake') && <button onClick={() => onNavigate('stocktake')}><span className="quick-action-icon count-action"><ClipboardCheck size={17} /></span> Kiểm kê <ChevronRight size={15} /></button>}
        <button onClick={() => onNavigate('inventory')}><span className="quick-action-icon inbound-action"><PackageCheck size={17} /></span> Kiểm tra tồn kho <ChevronRight size={15} /></button>
        {roleCanViewModule(role, 'reports') && <button onClick={() => onNavigate('reports')}><span className="quick-action-icon outbound-action"><Download size={17} /></span> Xem báo cáo <ChevronRight size={15} /></button>}
      </section>
    </div>
  </>
}

function DashboardMetricCard({ title, value, caption, icon: Icon, color }: { title: string; value: string; caption: string; icon: typeof Package; color: string }) {
  return <article className={`metric-card ${color}`}>
    <div className="metric-top"><span className={`metric-icon ${color}`}><Icon size={18} /></span><span className="metric-caption">{caption}</span></div>
    <div className="metric-value">{value}</div>
    <div className="metric-title">{title}</div>
  </article>
}

function isDocumentModule(active: WmsModuleKey): boolean {
  return ['receiving', 'shipping', 'transfers', 'stocktake'].includes(active)
}

export function WmsModule({ active, token, role, search, onSearchChange, onNotify }: Props) {
  const [rows, setRows] = useState<Row[]>([])
  const [categories, setCategories] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [modal, setModal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState<Row | null>(null)
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState<Record<string, string>>({})
  const [uploadedImageKeys, setUploadedImageKeys] = useState<string[]>([])
  const [imageUploading, setImageUploading] = useState(false)
  const [pendingAction, setPendingAction] = useState<string | null>(null)
  const [approvalDialog, setApprovalDialog] = useState<{ row: Row; decision: 'approve' | 'reject' } | null>(null)
  const [approvalReason, setApprovalReason] = useState('')
  const [approvalError, setApprovalError] = useState('')
  const [reportType, setReportType] = useState<'stock' | 'movements'>('stock')
  const [movementDays, setMovementDays] = useState(30)
  const [selectedDocument, setSelectedDocument] = useState<Row | null>(null)
  const [exporting, setExporting] = useState(false)
  const authHeaders = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token])
  const catalogResource = catalogKeys[active]
  const canManage = roleCanManageCatalog(role, active)
  const documentModule = isDocumentModule(active)

  async function cleanupUploadedImages(imageKeys: string[], keepImageKey?: string) {
    const unusedKeys = [...new Set(imageKeys)].filter((imageKey) => imageKey !== keepImageKey)
    await Promise.all(unusedKeys.map(async (imageKey) => {
      const response = await fetch(apiUrl(`/api/wms/catalog/products/images/${encodeURIComponent(imageKey)}`), {
        method: 'DELETE',
        headers: authHeaders,
      })
      if (!response.ok && response.status !== 404) {
        const body = await responseBody(response)
        throw new Error(errorMessage(body, 'Không thể dọn ảnh chưa sử dụng.'))
      }
    }))
  }

  function closeCatalogForm() {
    setModal(false)
    const keys = uploadedImageKeys
    setUploadedImageKeys([])
    void cleanupUploadedImages(keys).catch((cleanupError) => {
      onNotify(cleanupError instanceof Error ? cleanupError.message : 'Không thể dọn ảnh chưa sử dụng.')
    })
  }

  const load = useCallback(async () => {
    if (!roleCanViewModule(role, active)) {
      setRows([])
      setError('Tài khoản hiện tại không có quyền xem mục này.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      let path = ''
      if (catalogResource) path = `/api/wms/catalog/${catalogResource}`
      else if (active === 'inventory') path = '/api/wms/inventory'
      else if (documentModule) path = '/api/documents'
      else if (active === 'activity') path = '/api/wms/activity'
      else if (active === 'reports') {
        path = reportType === 'movements'
          ? `/api/wms/reports/movements?days=${movementDays}`
          : '/api/wms/reports/stock'
      }
      const response = await fetch(apiUrl(path), { headers: authHeaders })
      const body = await responseBody(response)
      if (!response.ok) throw new Error(errorMessage(body, 'Không thể tải dữ liệu.'))
      if (!isRecord(body) || !Array.isArray(body.data) || !body.data.every(isRow)) {
        throw new Error('Dữ liệu trả về không đúng định dạng.')
      }
      setRows(body.data)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không thể tải dữ liệu.')
    } finally {
      setLoading(false)
    }
  }, [active, authHeaders, catalogResource, documentModule, movementDays, reportType, role])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    if (active !== 'categories' && !(active === 'products' && canManage)) return
    const fetchCategories = async () => {
      try {
        const response = await fetch(apiUrl('/api/wms/catalog/categories'), { headers: authHeaders })
        const body = await responseBody(response)
        if (!response.ok) throw new Error(errorMessage(body, 'Không thể tải danh mục sản phẩm.'))
        if (!isRecord(body) || !Array.isArray(body.data) || !body.data.every(isRow)) {
          throw new Error('Dữ liệu danh mục không hợp lệ.')
        }
        setCategories(body.data)
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : 'Không thể tải danh mục sản phẩm.')
      }
    }
    void fetchCategories()
  }, [active, authHeaders, canManage])

  const visibleRows = useMemo(() => rows.filter((row) =>
    Object.values(row).some((value) => String(value ?? '').toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi'))),
  ), [rows, search])

  const fields = useMemo(() => catalogResource ? getCatalogFields(active, categories) : [], [active, catalogResource, categories])

  function openForm(row?: Row) {
    setEditing(row ?? null)
    setFormError('')
    setUploadedImageKeys([])
    setImageUploading(false)
    const values: Record<string, string> = {}
    for (const field of fields) {
      const property = field.key[0]!.toUpperCase() + field.key.slice(1)
      values[field.key] = row?.[property] == null ? '' : String(row[property])
    }
    setForm(values)
    setModal(true)
  }

  async function submitCatalog(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!catalogResource) return
    setSaving(true)
    setFormError('')
    try {
      const payload: Record<string, unknown> = {}
      for (const field of fields) {
        const value = form[field.key] ?? ''
        if (field.type === 'number') payload[field.key] = value === '' ? 0 : Number(value)
        else payload[field.key] = value === '' ? null : value
      }
      const url = editing?.Id
        ? `/api/wms/catalog/${catalogResource}/${editing.Id}`
        : `/api/wms/catalog/${catalogResource}`
      const response = await fetch(apiUrl(url), {
        method: editing?.Id ? 'PATCH' : 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const body = await responseBody(response)
      if (!response.ok) throw new Error(errorMessage(body, 'Không thể lưu dữ liệu.'))
      const savedImageKey = typeof payload.imageKey === 'string' ? payload.imageKey : undefined
      const oldImageKey = editing?.ImageKey
      const imagesToClean = [
        ...uploadedImageKeys,
        ...(oldImageKey !== savedImageKey && isUploadedProductImageKey(oldImageKey) ? [oldImageKey] : []),
      ]
      setUploadedImageKeys([])
      setModal(false)
      onNotify(editing ? 'Đã cập nhật thông tin' : 'Đã tạo dữ liệu mới')
      void cleanupUploadedImages(imagesToClean, savedImageKey).catch((cleanupError) => {
        onNotify(cleanupError instanceof Error ? cleanupError.message : 'Không thể dọn ảnh chưa sử dụng.')
      })
      await load()
    } catch (requestError) {
      setFormError(requestError instanceof Error ? requestError.message : 'Không thể lưu dữ liệu.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(row: Row) {
    if (!catalogResource || !row.Id) return
    const message = row.IsActive === false ? 'Kích hoạt lại bản ghi này?' : 'Ngừng hoạt động bản ghi này?'
    if (!window.confirm(message)) return
    setPendingAction(row.Id)
    try {
      const response = await fetch(apiUrl(`/api/wms/catalog/${catalogResource}/${row.Id}`), {
        method: 'PATCH',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: row.IsActive === false }),
      })
      const body = await responseBody(response)
      if (!response.ok) throw new Error(errorMessage(body, 'Không thể cập nhật trạng thái.'))
      onNotify('Đã cập nhật trạng thái')
      await load()
    } catch (requestError) {
      onNotify(requestError instanceof Error ? requestError.message : 'Không thể cập nhật trạng thái.')
    } finally {
      setPendingAction(null)
    }
  }

  async function approveDocument(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const row = approvalDialog?.row
    const decision = approvalDialog?.decision
    const reason = approvalReason.trim()
    if (!row?.Id || !decision) return
    if (!reason) {
      setApprovalError('Vui lòng nhập lý do xử lý phiếu.')
      return
    }
    setPendingAction(row.Id)
    try {
      const response = await fetch(apiUrl(`/api/documents/${row.Id}/approve`), {
        method: 'PATCH',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, reason }),
      })
      const body = await responseBody(response)
      if (!response.ok) throw new Error(errorMessage(body, 'Không thể xử lý phiếu.'))
      onNotify(decision === 'approve' ? 'Đã duyệt phiếu; tồn kho đã được cập nhật' : 'Đã từ chối phiếu')
      setApprovalDialog(null)
      setApprovalReason('')
      setApprovalError('')
      await load()
    } catch (requestError) {
      setApprovalError(requestError instanceof Error ? requestError.message : 'Không thể xử lý phiếu.')
    } finally {
      setPendingAction(null)
    }
  }

  function exportRows() {
    const period = active === 'reports' && reportType === 'movements' ? `-${movementDays}days` : ''
    csvDownload(visibleRows, `${active}${period}-${new Date().toISOString().slice(0, 10)}.csv`)
    onNotify(`Đã xuất ${visibleRows.length} dòng CSV`)
  }

  async function exportExcelRows() {
    setExporting(true)
    try {
      const period = active === 'reports' && reportType === 'movements' ? `-${movementDays}days` : ''
      const filename = `${active}${period}-${new Date().toISOString().slice(0, 10)}.xlsx`
      await xlsxDownload(visibleRows, filename, moduleLabels[active])
      onNotify(`Đã xuất ${visibleRows.length} dòng Excel`)
    } catch (exportError) {
      onNotify(exportError instanceof Error ? `Không thể xuất Excel: ${exportError.message}` : 'Không thể xuất tệp Excel.')
    } finally {
      setExporting(false)
    }
  }

  if (active === 'reports') {
    return (
      <div className="wms-module-content">
        <div className="module-demo-notice"><strong>Báo cáo trực tiếp:</strong> dữ liệu lấy từ SQL Server{reportType === 'movements' ? `; sổ biến động giới hạn ${movementDays} ngày gần nhất` : ''}.</div>
        <section className="panel wms-panel">
          <div className="wms-toolbar">
            <div className="wms-toolbar-title"><strong>Báo cáo {reportType === 'stock' ? 'tồn kho' : 'luân chuyển'}</strong><small>{visibleRows.length} dòng dữ liệu</small></div>
            <div className="wms-actions">
              <select value={reportType} onChange={(event) => setReportType(event.target.value as 'stock' | 'movements')} aria-label="Loại báo cáo">
                <option value="stock">Báo cáo tồn kho</option><option value="movements">Báo cáo luân chuyển</option>
              </select>
              {reportType === 'movements' && <select value={movementDays} onChange={(event) => setMovementDays(Number(event.target.value))} aria-label="Khoảng thời gian báo cáo">
                <option value={7}>7 ngày</option><option value={30}>30 ngày</option><option value={90}>90 ngày</option><option value={365}>365 ngày</option>
              </select>}
              <button className="outline-button" disabled={exporting} onClick={() => void exportExcelRows()}><Download size={15} /> Xuất Excel</button>
              <button className="outline-button" onClick={exportRows}><Download size={15} /> Xuất CSV</button>
              <button className="icon-button" onClick={() => void load()} aria-label="Tải lại"><RefreshCw size={16} /></button>
            </div>
          </div>
          <DataTable active={active} rows={visibleRows} loading={loading} error={error} columns={columnsFor(active, visibleRows, reportType, role)} onRetry={() => void load()} />
        </section>
      </div>
    )
  }

  const pageColumns = columnsFor(active, visibleRows, reportType, role)
  return (
    <div className="wms-module-content">
      {documentModule && <div className="module-demo-notice"><strong>Quy trình chứng từ:</strong> tạo phiếu ở trạng thái chờ duyệt; chỉ khi duyệt thành công, tồn kho mới thay đổi.</div>}
      {catalogResource && <div className="module-demo-notice"><strong>Dữ liệu trực tiếp:</strong> danh sách và thao tác được lưu trong SQL Server.</div>}
      {active === 'activity' && !roleCanViewActivity(role) && <div className="module-demo-notice">Tài khoản hiện tại không có quyền xem nhật ký hoạt động.</div>}
      <section className="panel wms-panel">
        <div className="wms-toolbar">
          <div className="wms-toolbar-title"><strong>{moduleLabels[active]}</strong><small>{rows.length} bản ghi</small></div>
          <div className="wms-actions">
            <label className="table-search"><Search size={15} /><input value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder="Tìm trong danh sách..." /></label>
            <button className="outline-button" disabled={exporting} onClick={() => void exportExcelRows()}><Download size={15} /> Xuất Excel</button>
            <button className="outline-button" onClick={exportRows}><Download size={15} /> Xuất CSV</button>
            {(catalogResource || active === 'inventory' || active === 'activity' || documentModule) && <button className="icon-button" onClick={() => void load()} aria-label="Tải lại"><RefreshCw size={16} /></button>}
            {catalogResource && roleCanCreateCatalog(role, active) && <button className="primary-button" onClick={() => openForm()}><Plus size={16} /> Thêm mới</button>}
            {documentModule && roleCanCreateDocs(role, active) && <button className="primary-button" onClick={() => { setEditing(null); setFormError(''); setModal(true) }}><FilePlus2 size={16} /> Tạo phiếu</button>}
          </div>
        </div>
        <DataTable
          active={active}
          rows={visibleRows}
          loading={loading}
          error={error}
          columns={pageColumns}
          onRetry={() => void load()}
          renderActions={(catalogResource && canManage) || documentModule ? (row) => {
            if (catalogResource && canManage) return <>
              <button className="row-action" disabled={!row.Id || pendingAction === row.Id} onClick={() => openForm(row)} title="Sửa"><Pencil size={14} /></button>
              <button className="row-action" disabled={!row.Id || pendingAction === row.Id} onClick={() => void toggleActive(row)} title={row.IsActive === false ? 'Kích hoạt' : 'Ngừng hoạt động'}>{pendingAction === row.Id ? <RefreshCw size={14} /> : <Trash2 size={14} />}</button>
            </>
            if (documentModule) return <>
              <button className="row-action" disabled={!row.Id} onClick={() => setSelectedDocument(row)} title="Xem chi tiết" aria-label={`Xem chi tiết ${text(row.DocumentNumber)}`}><Eye size={14} /></button>
              {roleCanApprove(role) && row.Status === 'PendingApproval' && <>
                <button className="row-action approve-action" disabled={!row.Id || pendingAction === row.Id} onClick={() => { setApprovalReason(''); setApprovalError(''); setApprovalDialog({ row, decision: 'approve' }) }} title="Duyệt" aria-label={`Duyệt ${text(row.DocumentNumber)}`}><Check size={15} /></button>
                <button className="row-action reject-action" disabled={!row.Id || pendingAction === row.Id} onClick={() => { setApprovalReason(''); setApprovalError(''); setApprovalDialog({ row, decision: 'reject' }) }} title="Từ chối" aria-label={`Từ chối ${text(row.DocumentNumber)}`}><X size={15} /></button>
              </>}
            </>
            return null
          } : undefined}
        />
        <div className="wms-table-footer"><span>Đang hiển thị <strong>{visibleRows.length}</strong> bản ghi</span><button className="text-button" onClick={exportRows}><Download size={14} /> Xuất CSV</button></div>
      </section>

      {modal && catalogResource && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving && !imageUploading) closeCatalogForm() }}>
        <section className="create-modal account-modal" role="dialog" aria-modal="true" aria-labelledby="catalog-modal-title">
          <div className="modal-header"><div><span className="modal-icon"><Package size={19} /></span><div><h2 id="catalog-modal-title">{editing ? 'Cập nhật' : 'Thêm'} {moduleLabels[active].toLocaleLowerCase('vi')}</h2><p>Thông tin được lưu trực tiếp vào hệ thống kho</p></div></div><button className="icon-button" disabled={saving || imageUploading} onClick={closeCatalogForm} aria-label="Đóng"><X size={19} /></button></div>
          <form onSubmit={submitCatalog}>
            {fields.map((field) => field.type === 'image' ? (
                    <div className="form-label" key={field.key}>
                      <span>{field.label}</span>
                      <ProductImagePicker
                        token={token}
                        value={form[field.key] ?? ''}
                        onChange={(value) => setForm({ ...form, [field.key]: value })}
                        onUploaded={(imageKey) => setUploadedImageKeys((keys) => [...new Set([...keys, imageKey])])}
                        onUploadingChange={setImageUploading}
                      />
                    </div>
            ) : <label className="form-label" key={field.key}>{field.label}
                    {field.type === 'select' ? <select required={field.required} value={form[field.key] ?? ''} onChange={(event) => setForm({ ...form, [field.key]: event.target.value })}>{field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
                      : field.type === 'textarea' ? <textarea required={field.required} maxLength={300} rows={2} value={form[field.key] ?? ''} onChange={(event) => setForm({ ...form, [field.key]: event.target.value })} />
                        : <input required={field.required} type={field.type ?? 'text'} min={field.type === 'number' ? 0 : undefined} step={field.key === 'unitCost' ? '0.01' : field.type === 'number' ? '0.001' : undefined} maxLength={300} value={form[field.key] ?? ''} onChange={(event) => setForm({ ...form, [field.key]: event.target.value })} />}
            </label>)}
            {formError && <div className="login-error" role="alert">{formError}</div>}
            <div className="modal-actions"><button type="button" className="outline-button" disabled={saving || imageUploading} onClick={closeCatalogForm}>Hủy</button><button type="submit" className="primary-button" disabled={saving || imageUploading}><Check size={15} />{saving ? 'Đang lưu...' : imageUploading ? 'Đang tải ảnh...' : 'Lưu thông tin'}</button></div>
          </form>
        </section>
      </div>}

      {modal && documentModule && <DocumentForm
        active={active}
        token={token}
        role={role}
        onClose={() => setModal(false)}
        onSuccess={async () => { setModal(false); onNotify('Đã tạo phiếu chờ duyệt'); await load() }}
      />}
      {selectedDocument?.Id && <DocumentDetails
        token={token}
        documentId={selectedDocument.Id}
        onClose={() => setSelectedDocument(null)}
      />}
      {approvalDialog && <div className="modal-backdrop" onMouseDown={(event) => {
        if (event.target === event.currentTarget && pendingAction !== approvalDialog.row.Id) {
          setApprovalDialog(null)
          setApprovalReason('')
          setApprovalError('')
        }
      }}>
        <section className="create-modal" role="dialog" aria-modal="true" aria-labelledby="approval-dialog-title">
          <div className="modal-header">
            <div><span className="modal-icon">{approvalDialog.decision === 'approve' ? <Check size={19} /> : <X size={19} />}</span>
              <div><h2 id="approval-dialog-title">{approvalDialog.decision === 'approve' ? 'Duyệt phiếu' : 'Từ chối phiếu'}</h2><p>{text(approvalDialog.row.DocumentNumber)}</p></div>
            </div>
            <button type="button" className="icon-button" disabled={pendingAction === approvalDialog.row.Id} onClick={() => {
              setApprovalDialog(null)
              setApprovalReason('')
              setApprovalError('')
            }} aria-label="Đóng"><X size={19} /></button>
          </div>
          <form onSubmit={(event) => void approveDocument(event)}>
            <label className="form-label">Lý do {approvalDialog.decision === 'approve' ? 'duyệt' : 'từ chối'}
              <textarea autoFocus required maxLength={500} rows={3} value={approvalReason} onChange={(event) => setApprovalReason(event.target.value)} placeholder="Nhập lý do xử lý phiếu..." />
            </label>
            {approvalError && <div className="login-error" role="alert">{approvalError}</div>}
            <div className="modal-actions">
              <button type="button" className="outline-button" disabled={pendingAction === approvalDialog.row.Id} onClick={() => {
                setApprovalDialog(null)
                setApprovalReason('')
                setApprovalError('')
              }}>Hủy</button>
              <button type="submit" className="primary-button" disabled={pendingAction === approvalDialog.row.Id}>
                {pendingAction === approvalDialog.row.Id ? <RefreshCw size={15} /> : approvalDialog.decision === 'approve' ? <Check size={15} /> : <X size={15} />}
                {pendingAction === approvalDialog.row.Id ? 'Đang xử lý...' : approvalDialog.decision === 'approve' ? 'Xác nhận duyệt' : 'Xác nhận từ chối'}
              </button>
            </div>
          </form>
        </section>
      </div>}
    </div>
  )
}

function columnsFor(active: WmsModuleKey, rows: Row[], reportType: 'stock' | 'movements', role: string): string[] {
  if (catalogKeys[active]) {
    const columns = catalogColumns(active, rows)
    return roleCanSeeFinancialData(role) ? columns : columns.filter((column) => column !== 'UnitCost')
  }
  if (active === 'inventory') {
    const columns = ['WarehouseName', 'Sku', 'ProductName', 'CategoryName', 'Quantity', 'Unit', 'MinimumStock', 'StockValue', 'StockStatus']
    return roleCanSeeFinancialData(role) ? columns : columns.filter((column) => column !== 'StockValue')
  }
  if (active === 'reports') return reportType === 'movements'
    ? ['DocumentNumber', 'Type', 'Warehouse', 'Sku', 'Product', 'QuantityDelta', 'Unit', 'PerformedBy', 'CreatedAt']
    : ['Warehouse', 'Sku', 'Product', 'Category', 'Unit', 'Quantity', 'MinimumStock', 'UnitCost', 'StockValue', 'Status']
  if (active === 'activity') return ['CreatedAt', 'DisplayName', 'Action', 'EntityType', 'Details']
  return ['DocumentNumber', 'Type', 'SourceWarehouse', 'DestinationWarehouse', 'Reason', 'CreatedBy', 'CreatedAt', 'Status']
}

function DataTable({
  active, rows, loading, error, columns, onRetry, renderActions,
}: {
  active: WmsModuleKey
  rows: Row[]
  loading: boolean
  error: string
  columns: string[]
  onRetry: () => void
  renderActions?: (row: Row) => React.ReactNode
}) {
  if (loading) return <div className="employee-state">Đang tải dữ liệu từ hệ thống...</div>
  if (error) return <div className="employee-state employee-error"><strong>{error}</strong><button className="outline-button" onClick={onRetry}>Thử lại</button></div>
  if (rows.length === 0) return <div className="employee-state">Không có dữ liệu{active === 'products' ? '. Hãy thêm sản phẩm hoặc kiểm tra bộ lọc.' : '.'}</div>
  return <div className="table-scroll"><table className="wms-data-table"><thead><tr>{columns.map((column) => <th key={column}>{heading(column).toLocaleUpperCase('vi')}</th>)}{renderActions && <th>THAO TÁC</th>}</tr></thead><tbody>
    {rows.map((row, index) => <tr key={String(row.Id ?? `${row.DocumentNumber ?? ''}-${row.Sku ?? ''}-${index}`)}>
      {columns.map((column) => <td key={column}>
        {column === 'ImageKey'
          ? <ProductImageCell imageKey={row.ImageKey} name={String(row.Name ?? '')} />
          : column === 'Status' || column === 'StockStatus' || column === 'IsActive'
          ? <StatusCell value={column === 'IsActive' ? row.IsActive ? 'Đang hoạt động' : 'Đã ngừng' : row[column]} />
          : column === 'Type' ? <DocumentTypeCell value={row[column]} />
            : column === 'UnitCost' || column === 'StockValue'
              ? row[column] === null || row[column] === undefined ? '—' : `${new Intl.NumberFormat('vi-VN').format(Number(row[column]))} ₫`
              : column === 'QuantityDelta'
                ? <span className={Number(row[column]) < 0 ? 'delta-negative' : 'delta-positive'}>{Number(row[column]) > 0 ? '+' : ''}{text(row[column])}</span>
                : text(row[column])}
      </td>)}
      {renderActions && <td><div className="row-actions">{renderActions(row)}</div></td>}
    </tr>)}
  </tbody></table></div>
}

function ProductImagePicker({
  token, value, onChange, onUploaded, onUploadingChange,
}: {
  token: string
  value: string
  onChange: (value: string) => void
  onUploaded: (imageKey: string) => void
  onUploadingChange: (uploading: boolean) => void
}) {
  const selected = productImages.find((image) => image.key === value)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  async function uploadImage(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.')
      return
    }
    if (file.size === 0 || file.size > 4 * 1024 * 1024) {
      setError('Ảnh phải có dung lượng tối đa 4 MB.')
      return
    }
    setError('')
    setUploading(true)
    onUploadingChange(true)
    try {
      const response = await fetch(apiUrl('/api/wms/catalog/products/images'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': file.type },
        body: file,
      })
      const body = await responseBody(response)
      if (!response.ok) throw new Error(errorMessage(body, 'Không thể tải ảnh lên.'))
      if (!isRecord(body) || !isUploadedProductImageKey(body.imageKey)) {
        throw new Error('Phản hồi tải ảnh không hợp lệ.')
      }
      onUploaded(body.imageKey)
      onChange(body.imageKey)
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Không thể tải ảnh lên.')
    } finally {
      setUploading(false)
      onUploadingChange(false)
    }
  }

  const previewSource = productImageSource(value)
  return <>
    <div className="product-image-picker">
      <select value={value} onChange={(event) => onChange(event.target.value)} aria-label="Ảnh sản phẩm">
        <option value="">Không chọn ảnh</option>
        {value && !selected && <option value={value}>Ảnh đã tải lên</option>}
        {productImages.map((image) => <option key={image.key} value={image.key}>{image.label}</option>)}
      </select>
      <label className="product-image-upload">
        <input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={(event) => void uploadImage(event)} />
        <Upload size={14} />{uploading ? 'Đang tải...' : 'Tải ảnh'}
      </label>
      {previewSource && <img src={previewSource} alt={selected?.label ?? 'Ảnh sản phẩm đã tải lên'} />}
    </div>
    <small className="field-hint">JPG, PNG hoặc WebP · tối đa 4 MB</small>
    {error && <span className="login-error product-image-error" role="alert">{error}</span>}
  </>
}

function ProductImageCell({ imageKey, name }: { imageKey: unknown; name: string }) {
  const source = productImageSource(imageKey)
  return source
    ? <img className="product-image-thumb" src={source} alt={name ? `Ảnh ${name}` : 'Ảnh sản phẩm'} />
    : <span className="product-image-empty" aria-label="Chưa có ảnh"><Package size={16} /></span>
}

function DocumentDetails({ token, documentId, onClose }: { token: string; documentId: string; onClose: () => void }) {
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(apiUrl(`/api/wms/documents/${documentId}`), {
        headers: { Authorization: `Bearer ${token}` },
      })
      const body = await responseBody(response)
      if (!response.ok) throw new Error(errorMessage(body, 'Không thể tải chi tiết chứng từ.'))
      if (!isRecord(body) || !Array.isArray(body.Lines) || !body.Lines.every(isRecord)) {
        throw new Error('Dữ liệu chi tiết chứng từ không hợp lệ.')
      }
      setDetail(body)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không thể tải chi tiết chứng từ.')
    } finally {
      setLoading(false)
    }
  }, [documentId, token])

  useEffect(() => { void load() }, [load])

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="create-modal account-modal document-modal" role="dialog" aria-modal="true" aria-labelledby="document-details-title">
      <div className="modal-header">
        <div><span className="modal-icon"><Eye size={19} /></span><div><h2 id="document-details-title">Chi tiết chứng từ</h2><p>{text(detail?.DocumentNumber ?? 'Đang tải...')}</p></div></div>
        <button className="icon-button" onClick={onClose} aria-label="Đóng"><X size={19} /></button>
      </div>
      {loading ? <div className="employee-state">Đang tải chi tiết chứng từ...</div> : error ? (
        <div className="employee-state employee-error"><strong>{error}</strong><button className="outline-button" onClick={() => void load()}>Thử lại</button></div>
      ) : detail ? <>
        <div className="document-detail-summary">
          <div><span>Loại phiếu</span><strong><DocumentTypeCell value={detail.Type} /></strong></div>
          <div><span>Trạng thái</span><strong><StatusCell value={detail.Status} /></strong></div>
          <div><span>Ngày tạo</span><strong>{text(detail.CreatedAt)}</strong></div>
          <div><span>Người tạo</span><strong>{text(detail.CreatedBy)}</strong></div>
          <div><span>Kho xuất</span><strong>{text(detail.SourceWarehouse)}</strong></div>
          <div><span>Kho nhận</span><strong>{text(detail.DestinationWarehouse)}</strong></div>
          <div className="document-detail-reason"><span>Lý do</span><strong>{text(detail.Reason)}</strong></div>
          {typeof detail.ReviewedBy === 'string' && <div><span>Người duyệt</span><strong>{text(detail.ReviewedBy)}</strong></div>}
          {typeof detail.ReviewReason === 'string' && <div className="document-detail-reason"><span>Lý do duyệt / từ chối</span><strong>{text(detail.ReviewReason)}</strong></div>}
        </div>
        <div className="document-detail-lines">
          <strong>Sản phẩm trong phiếu</strong>
          {Array.isArray(detail.Lines) && detail.Lines.length === 0 ? <div className="employee-state">Phiếu chưa có sản phẩm.</div> :
            <div className="table-scroll"><table><thead><tr><th>MÃ SẢN PHẨM</th><th>TÊN SẢN PHẨM</th><th>SỐ LƯỢNG</th><th>ĐƠN VỊ</th></tr></thead><tbody>
              {(Array.isArray(detail.Lines) ? detail.Lines : []).filter(isRecord).map((line, index) => <tr key={`${String(line.ProductId ?? line.Sku ?? index)}`}>
                <td className="doc-code">{text(line.Sku)}</td><td>{text(line.Name)}</td><td>{text(line.Quantity)}</td><td>{text(line.Unit)}</td>
              </tr>)}
            </tbody></table></div>}
        </div>
        <div className="modal-actions"><button className="outline-button" onClick={onClose}>Đóng</button></div>
      </> : null}
    </section>
  </div>
}

function StatusCell({ value }: { value: unknown }) {
  const label = typeof value === 'string' ? value : String(value ?? '')
  const tone = ['Approved', 'Available', 'Đang hoạt động'].includes(label) ? 'approved'
    : ['PendingApproval', 'LowStock', 'Sắp hết'].includes(label) ? 'waiting'
      : ['OutOfStock', 'Rejected', 'Đã ngừng', 'Hết hàng', 'Cancelled'].includes(label) ? 'danger' : 'processing'
  const translated: Record<string, string> = {
    Approved: 'Đã duyệt', PendingApproval: 'Chờ duyệt', Rejected: 'Từ chối',
    Cancelled: 'Đã hủy', Available: 'Còn hàng', LowStock: 'Sắp hết',
    OutOfStock: 'Hết hàng',
  }
  return <span className={`status-badge ${tone}`}><i />{translated[label] ?? label}</span>
}

function DocumentTypeCell({ value }: { value: unknown }) {
  const labels: Record<string, string> = { Inbound: 'Nhập kho', Outbound: 'Xuất kho', Transfer: 'Chuyển kho', Stocktake: 'Kiểm kê' }
  const icons: Record<string, typeof ArrowDownToLine> = { Inbound: ArrowDownToLine, Outbound: ArrowUpFromLine, Transfer: ArrowLeftRight, Stocktake: ClipboardCheck }
  const type = String(value ?? '')
  const Icon = icons[type] ?? Package
  return <span className="doc-kind green"><Icon size={14} />{labels[type] ?? type}</span>
}

type WarehouseChoice = { Id: string; Name: string; IsActive?: boolean }
type ProductChoice = { Id: string; Sku: string; Name: string; Unit: string; UnitCost: number; IsActive?: boolean }
type PartnerChoice = { Id: string; Name: string; IsActive?: boolean }

function DocumentForm({ active, token, role, onClose, onSuccess }: { active: WmsModuleKey; token: string; role: string; onClose: () => void; onSuccess: () => Promise<void> }) {
  const type = docTypeFor(active)
  const [warehouses, setWarehouses] = useState<WarehouseChoice[]>([])
  const [products, setProducts] = useState<ProductChoice[]>([])
  const [partners, setPartners] = useState<PartnerChoice[]>([])
  const [source, setSource] = useState('')
  const [destination, setDestination] = useState('')
  const [partnerId, setPartnerId] = useState('')
  const [reason, setReason] = useState('')
  const [productId, setProductId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [lines, setLines] = useState<{ productId: string; quantity: number }[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token])

  useEffect(() => {
    let activeEffect = true
    async function loadLookups() {
      setLoading(true)
      setError('')
      try {
        const resources = await Promise.all([
          fetch(apiUrl('/api/wms/catalog/warehouses'), { headers }).then(responseBody),
          fetch(apiUrl('/api/wms/catalog/products'), { headers }).then(responseBody),
          role === 'Admin' || role === 'WarehouseManager'
            ? fetch(apiUrl('/api/wms/catalog/suppliers'), { headers }).then(responseBody)
            : Promise.resolve({ data: [] }),
          role === 'Admin' || role === 'WarehouseManager'
            ? fetch(apiUrl('/api/wms/catalog/customers'), { headers }).then(responseBody)
            : Promise.resolve({ data: [] }),
        ])
        const [warehouseBody, productBody, supplierBody, customerBody] = resources
        if (![warehouseBody, productBody, supplierBody, customerBody].every((body) => isRecord(body) && Array.isArray(body.data))) {
          throw new Error('Không tải được dữ liệu chọn kho/sản phẩm.')
        }
        if (activeEffect) {
          setWarehouses((warehouseBody as { data: WarehouseChoice[] }).data.filter((warehouse) => warehouse.IsActive !== false))
          setProducts((productBody as { data: ProductChoice[] }).data.filter((product) => product.Id && product.IsActive !== false))
          setPartners((type === 'Inbound'
            ? (supplierBody as { data: PartnerChoice[] }).data
            : (customerBody as { data: PartnerChoice[] }).data).filter((partner) => partner.IsActive !== false))
        }
      } catch (requestError) {
        if (activeEffect) setError(requestError instanceof Error ? requestError.message : 'Không thể tải dữ liệu cho phiếu.')
      } finally {
        if (activeEffect) setLoading(false)
      }
    }
    void loadLookups()
    return () => { activeEffect = false }
  }, [headers, role, type])

  function addLine() {
    const amount = Number(quantity)
    if (!productId || !Number.isFinite(amount) || (type === 'Stocktake' ? amount < 0 : amount <= 0)) {
      setError(type === 'Stocktake' ? 'Chọn sản phẩm và nhập số lượng kiểm kê từ 0 trở lên.' : 'Chọn sản phẩm và nhập số lượng lớn hơn 0.')
      return
    }
    if (lines.some((line) => line.productId === productId)) {
      setError('Mỗi sản phẩm chỉ được thêm một lần trong một phiếu.')
      return
    }
    setLines([...lines, { productId, quantity: amount }])
    setProductId('')
    setQuantity('')
    setError('')
  }

  async function createDocument(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (lines.length === 0) {
      setError('Thêm ít nhất một sản phẩm vào phiếu.')
      return
    }
    if (!source && (type === 'Outbound' || type === 'Transfer' || type === 'Stocktake')) {
      setError('Chọn kho xuất hoặc kho cần kiểm kê.')
      return
    }
    if (!destination && (type === 'Inbound' || type === 'Transfer')) {
      setError('Chọn kho nhận hàng.')
      return
    }
    if (type === 'Transfer' && source === destination) {
      setError('Kho xuất và kho nhận phải khác nhau.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const response = await fetch(apiUrl('/api/documents'), {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          sourceWarehouseId: source || null,
          destinationWarehouseId: destination || null,
          supplierId: type === 'Inbound' ? partnerId || null : null,
          customerId: type === 'Outbound' ? partnerId || null : null,
          reason: reason.trim(),
          lines,
        }),
      })
      const body = await responseBody(response)
      if (!response.ok) throw new Error(errorMessage(body, 'Không thể tạo phiếu.'))
      await onSuccess()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không thể tạo phiếu.')
    } finally {
      setSaving(false)
    }
  }

  const title = moduleLabels[active].toLocaleLowerCase('vi')
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}>
    <section className="create-modal account-modal document-modal" role="dialog" aria-modal="true" aria-labelledby="document-modal-title">
      <div className="modal-header"><div><span className="modal-icon"><FilePlus2 size={19} /></span><div><h2 id="document-modal-title">Tạo {title}</h2><p>Phiếu sẽ ở trạng thái chờ duyệt; tồn kho chưa thay đổi</p></div></div><button className="icon-button" disabled={saving} onClick={onClose} aria-label="Đóng"><X size={19} /></button></div>
      {loading ? <div className="employee-state">Đang tải kho, sản phẩm và đối tác...</div> : <form onSubmit={createDocument}>
        {type !== 'Inbound' && <label className="form-label">Kho xuất / kho kiểm kê<select required value={source} onChange={(event) => setSource(event.target.value)}><option value="">Chọn kho</option>{warehouses.map((warehouse) => <option key={warehouse.Id} value={warehouse.Id}>{warehouse.Name}</option>)}</select></label>}
        {(type === 'Inbound' || type === 'Transfer') && <label className="form-label">Kho nhận<select required value={destination} onChange={(event) => setDestination(event.target.value)}><option value="">Chọn kho</option>{warehouses.map((warehouse) => <option key={warehouse.Id} value={warehouse.Id}>{warehouse.Name}</option>)}</select></label>}
        {(type === 'Inbound' || type === 'Outbound') && (role === 'Admin' || role === 'WarehouseManager') && <label className="form-label">{type === 'Inbound' ? 'Nhà cung cấp' : 'Khách hàng'}<select value={partnerId} onChange={(event) => setPartnerId(event.target.value)}><option value="">Không chọn</option>{partners.filter((partner) => partner.Id).map((partner) => <option key={partner.Id} value={partner.Id}>{partner.Name}</option>)}</select></label>}
        <label className="form-label">Lý do / căn cứ<input required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Ví dụ: theo đơn mua hàng..." /></label>
        <div className="line-entry">
          <label className="form-label">Sản phẩm<select value={productId} onChange={(event) => setProductId(event.target.value)}><option value="">Chọn sản phẩm</option>{products.filter((product) => product.Id && !lines.some((line) => line.productId === product.Id)).map((product) => <option key={product.Id} value={product.Id}>{product.Sku} — {product.Name}</option>)}</select></label>
          <label className="form-label">{type === 'Stocktake' ? 'Số lượng kiểm kê' : 'Số lượng'}<input type="number" min={type === 'Stocktake' ? 0 : 0.001} step="0.001" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
          <button type="button" className="outline-button add-line-button" onClick={addLine} aria-label="Thêm sản phẩm"><Plus size={17} /></button>
        </div>
        {lines.length > 0 && <div className="document-lines">{lines.map((line) => {
          const product = products.find((candidate) => candidate.Id === line.productId)
          return <div key={line.productId}><span><strong>{product?.Sku}</strong> {product?.Name}</span><span>{line.quantity} {product?.Unit}<button type="button" aria-label="Xóa sản phẩm" onClick={() => setLines(lines.filter((item) => item.productId !== line.productId))}><X size={14} /></button></span></div>
        })}</div>}
        {error && <div className="login-error" role="alert">{error}</div>}
        <div className="modal-note"><ShieldCheck size={16} /><span>Chỉ người có quyền mới duyệt phiếu. Phiếu xuất sẽ bị từ chối nếu tồn khả dụng không đủ.</span></div>
        <div className="modal-actions"><button type="button" className="outline-button" disabled={saving} onClick={onClose}>Hủy</button><button type="submit" className="primary-button" disabled={saving}><FilePlus2 size={15} />{saving ? 'Đang tạo...' : 'Tạo phiếu chờ duyệt'}</button></div>
      </form>}
    </section>
  </div>
}
