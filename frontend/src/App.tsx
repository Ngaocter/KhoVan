import { useEffect, useState } from 'react'
import { apiUrl } from './api'
import {
  Activity, ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, Boxes,
  CalendarDays, Check, ChevronDown, ChevronRight, CircleHelp, ClipboardCheck, FileBarChart2,
  Eye, EyeOff, LayoutDashboard, LockKeyhole, LogOut, Menu, MoreHorizontal,
  Package, PackageCheck, Search, Settings2, ShieldCheck, UserPlus, Truck, Users, Warehouse, X,
} from 'lucide-react'
import { WmsDashboard, WmsModule } from './WmsModule'
import loginBanner from '../../img/imgi_65_slider-2.jpg'

type ModuleKey = 'dashboard' | 'products' | 'categories' | 'warehouses' | 'suppliers' | 'customers' | 'receiving' | 'shipping' | 'transfers' | 'stocktake' | 'inventory' | 'employees' | 'reports' | 'activity'

const navigation: { label: string; key: ModuleKey; icon: typeof LayoutDashboard; section?: string }[] = [
  { label: 'Tổng quan', key: 'dashboard', icon: LayoutDashboard, section: 'KHÔNG GIAN LÀM VIỆC' },
  { label: 'Sản phẩm', key: 'products', icon: Package },
  { label: 'Danh mục', key: 'categories', icon: Boxes },
  { label: 'Kho hàng', key: 'warehouses', icon: Warehouse },
  { label: 'Nhà cung cấp', key: 'suppliers', icon: Truck },
  { label: 'Khách hàng', key: 'customers', icon: Users },
  { label: 'Phiếu nhập', key: 'receiving', icon: ArrowDownToLine, section: 'VẬN HÀNH KHO' },
  { label: 'Phiếu xuất', key: 'shipping', icon: ArrowUpFromLine },
  { label: 'Chuyển kho', key: 'transfers', icon: ArrowLeftRight },
  { label: 'Kiểm kê', key: 'stocktake', icon: ClipboardCheck },
  { label: 'Tồn kho', key: 'inventory', icon: PackageCheck, section: 'PHÂN TÍCH & QUẢN TRỊ' },
  { label: 'Nhân viên', key: 'employees', icon: Users },
  { label: 'Báo cáo', key: 'reports', icon: FileBarChart2 },
  { label: 'Nhật ký hoạt động', key: 'activity', icon: Activity },
]

const roleNavigation: Record<string, readonly ModuleKey[]> = {
  Admin: navigation.map((item) => item.key),
  WarehouseManager: ['dashboard', 'products', 'categories', 'warehouses', 'receiving', 'shipping', 'transfers', 'stocktake', 'inventory', 'employees', 'reports', 'activity'],
  WarehouseStaff: ['dashboard', 'products', 'warehouses', 'receiving', 'shipping', 'stocktake', 'inventory'],
  Accountant: ['dashboard', 'products', 'warehouses', 'suppliers', 'receiving', 'shipping', 'inventory', 'reports'],
  Viewer: ['dashboard', 'products', 'warehouses', 'inventory'],
}

function canViewNavigation(role: string, key: ModuleKey): boolean {
  return roleNavigation[role]?.includes(key) ?? false
}

const moduleLabels: Record<ModuleKey, string> = Object.fromEntries(navigation.map((item) => [item.key, item.label])) as Record<ModuleKey, string>
type CurrentUser = { id: string; email: string; displayName: string; role: string; warehouseId: string | null }

function App() {
  const [token, setToken] = useState<string | null>(() =>
    new URLSearchParams(window.location.search).has('resetToken') ? null : sessionStorage.getItem('wms_token'),
  )
  const [authLoading, setAuthLoading] = useState(() =>
    !new URLSearchParams(window.location.search).has('resetToken') && Boolean(sessionStorage.getItem('wms_token')),
  )
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null)
  const [active, setActive] = useState<ModuleKey>('dashboard')
  const [query, setQuery] = useState('')
  const [showProfile, setShowProfile] = useState(false)
  const [showPasswordForm, setShowPasswordForm] = useState(false)
  const [toast, setToast] = useState('')
  const [mobileNav, setMobileNav] = useState(false)
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('resetToken')) {
      sessionStorage.removeItem('wms_token')
    }
  }, [])

  const isDashboard = active === 'dashboard'
  const currentRole = currentUser?.role ?? 'Viewer'
  const todayLabel = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(new Date()).toLocaleUpperCase('vi')

  useEffect(() => {
    if (!token) {
      setAuthLoading(false)
      return
    }
    let active = true
    fetch(apiUrl('/api/auth/me'), { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => {
        if (!response.ok) throw new Error('Session is no longer valid')
        return response.json()
      })
      .then((body: unknown) => {
        if (typeof body !== 'object' || body === null || !('user' in body) ||
            typeof body.user !== 'object' || body.user === null ||
            !('id' in body.user) || typeof body.user.id !== 'string' ||
            !('email' in body.user) || typeof body.user.email !== 'string' ||
            !('displayName' in body.user) || typeof body.user.displayName !== 'string' ||
            !('role' in body.user) || typeof body.user.role !== 'string' ||
            !('warehouseId' in body.user) ||
            !(typeof body.user.warehouseId === 'string' || body.user.warehouseId === null)) {
          throw new Error('Invalid session response')
        }
        if (active) {
          setCurrentUser({
            id: body.user.id,
            email: body.user.email,
            displayName: body.user.displayName,
            role: body.user.role,
            warehouseId: body.user.warehouseId,
          })
          setAuthLoading(false)
        }
      })
      .catch(() => {
        if (active) {
          sessionStorage.removeItem('wms_token')
          setToken(null)
          setCurrentUser(null)
          setAuthLoading(false)
        }
      })
    return () => { active = false }
  }, [token])

  function notify(message: string) {
    setToast(message)
    window.setTimeout(() => setToast(''), 2600)
  }

  function signOut() {
    sessionStorage.removeItem('wms_token')
    setToken(null)
    setCurrentUser(null)
    setShowProfile(false)
  }

  useEffect(() => {
    if (currentUser && !canViewNavigation(currentUser.role, active)) setActive('dashboard')
  }, [active, currentUser])

  if (!token) {
    return <LoginPage onLogin={(nextToken) => {
      sessionStorage.setItem('wms_token', nextToken)
      setAuthLoading(true)
      setToken(nextToken)
    }} />
  }
  if (authLoading) {
    return <main className="auth-loading"><span className="brand-mark"><Boxes size={21} /></span><span>Đang xác thực phiên đăng nhập...</span></main>
  }

  return (
    <div className="app-shell">
      {mobileNav && <button className="mobile-backdrop" onClick={() => setMobileNav(false)} aria-label="Đóng menu" />}
      <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark"><Boxes size={21} strokeWidth={2.2} /></div>
          <span>khovận<span className="brand-dot">.</span></span>
        </div>
        <div className="workspace-switch">
          <span className="workspace-avatar">KV</span>
          <span className="workspace-copy"><strong>Hệ thống kho</strong><small>Không gian làm việc</small></span>
        </div>
        <nav className="side-nav" aria-label="Điều hướng chính">
          {navigation.filter(({ key }) => canViewNavigation(currentRole, key)).map(({ label, key, icon: Icon, section }) => (
            <div key={key}>
              {section && <div className="nav-section">{section}</div>}
              <button className={`nav-item ${active === key ? 'nav-active' : ''}`} onClick={() => { setActive(key); setMobileNav(false) }}>
                <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
              </button>
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon"><CircleHelp size={17} /></div>
            <strong>Cần trợ giúp?</strong>
            <span>Vui lòng liên hệ quản trị viên hệ thống.</span>
          </div>
          <button className="nav-item settings-item" onClick={() => setShowPasswordForm(true)}><LockKeyhole size={18} /><span>Đổi mật khẩu</span></button>
          <button className="user-profile" onClick={() => setShowProfile(!showProfile)}>
            <span className="user-avatar">{userInitials(currentUser?.displayName)}</span>
            <span className="user-copy"><strong>{currentUser?.displayName}</strong><small>{roleLabels[currentUser?.role ?? ''] ?? currentUser?.role}</small></span>
            <MoreHorizontal size={19} />
          </button>
          {showProfile && <div className="profile-popover">
            <button onClick={() => { setShowPasswordForm(true); setShowProfile(false) }}><LockKeyhole size={15} /> Đổi mật khẩu</button>
            <button onClick={signOut}><LogOut size={15} /> Đăng xuất</button>
          </div>}
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMobileNav(true)} aria-label="Mở menu"><Menu size={21} /></button>
          <div className="breadcrumbs"><span>Không gian làm việc</span><ChevronRight size={14} /><strong>{moduleLabels[active]}</strong></div>
          <div className="topbar-actions">
            <div className={`global-search ${mobileSearchOpen ? 'global-search-open' : ''}`}>
              <button
                className="mobile-search-toggle"
                type="button"
                aria-label={mobileSearchOpen ? 'Đóng tìm kiếm' : 'Mở tìm kiếm'}
                aria-expanded={mobileSearchOpen}
                onClick={() => setMobileSearchOpen((open) => !open)}
              >
                {mobileSearchOpen ? <X size={16} /> : <Search size={16} />}
              </button>
              <input
                autoFocus={mobileSearchOpen}
                aria-label="Tìm sản phẩm, mã phiếu"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    setMobileSearchOpen(false)
                    event.currentTarget.blur()
                  }
                }}
                placeholder="Tìm sản phẩm, mã phiếu..."
              />
            </div>
            <span className="topbar-divider" />
            <button className="topbar-user" onClick={() => setShowProfile(!showProfile)} aria-label={`Tài khoản ${currentUser?.displayName ?? ''}`}><span className="user-avatar">{userInitials(currentUser?.displayName)}</span><ChevronDown size={14} /></button>
          </div>
        </header>

        <div className="page-content">
          <div className="page-heading">
            <div>
              <div className="eyebrow"><span className="live-dot" /> {todayLabel}</div>
              <h1>{isDashboard ? 'Tổng quan kho hàng' : moduleLabels[active]}</h1>
              <p>{isDashboard ? 'Đây là những gì đang diễn ra trong hệ thống kho của bạn hôm nay.' : `Theo dõi và quản lý ${moduleLabels[active].toLocaleLowerCase('vi')} trong toàn bộ hệ thống.`}</p>
            </div>
            <div className="heading-actions">
              {isDashboard ? (
                <div className="period-select"><CalendarDays size={16} /><span>Dữ liệu thời gian thực</span></div>
              ) : null}
            </div>
          </div>

          {isDashboard ? (
            <WmsDashboard token={token} query={query} role={currentRole} onNavigate={setActive} />
          ) : active === 'employees' ? (
            <EmployeeManagement
              token={token}
              canManageUsers={currentRole === 'Admin' || currentRole === 'WarehouseManager'}
              currentUserRole={currentRole}
              currentUserId={currentUser?.id ?? ''}
              currentWarehouseId={currentUser?.warehouseId ?? null}
              onNotify={notify}
            />
          ) : (
            <WmsModule active={active} search={query} token={token} role={currentUser?.role ?? 'Viewer'} onSearchChange={setQuery} onNotify={notify} />
          )}
          <footer className="page-footer"><span>© {new Date().getFullYear()} KhoVận · WMS v1.0.0</span><span><ShieldCheck size={14} /> Dữ liệu được bảo mật</span></footer>
        </div>
      </main>

      {showPasswordForm && <PasswordChangeForm
        token={token}
        onClose={() => setShowPasswordForm(false)}
        onChanged={(nextToken) => {
          sessionStorage.setItem('wms_token', nextToken)
          setToken(nextToken)
          setShowPasswordForm(false)
          notify('Đã đổi mật khẩu thành công')
        }}
      />}
      {toast && <div className="toast"><span><Check size={15} /></span>{toast}</div>}
    </div>
  )
}

function userInitials(name?: string): string {
  if (!name) return '—'
  return name.trim().split(/\s+/).slice(-1)[0]?.slice(0, 2).toLocaleUpperCase('vi') ?? '—'
}

function LoginPage({ onLogin }: { onLogin: (token: string) => void }) {
  const initialResetToken = new URLSearchParams(window.location.search).get('resetToken')
  const [mode, setMode] = useState<'login' | 'request' | 'sent' | 'reset'>(initialResetToken ? 'reset' : 'login')
  const [resetToken] = useState(initialResetToken ?? '')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (initialResetToken) window.history.replaceState(null, '', window.location.pathname)
  }, [initialResetToken])

  function getResponseError(body: unknown, fallback: string): string {
    return typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string'
      ? body.error
      : fallback
  }

  function returnToLogin() {
    if (resetToken) window.history.replaceState(null, '', window.location.pathname)
    setMode('login')
    setError('')
    setNotice('')
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSubmitting(true)
    try {
      const response = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const body: unknown = await response.json()
      if (!response.ok) {
        setError(getResponseError(body, 'Không thể đăng nhập.'))
        return
      }
      if (typeof body !== 'object' || body === null || !('token' in body) || typeof body.token !== 'string') {
        setError('Phản hồi đăng nhập không hợp lệ.')
        return
      }
      sessionStorage.setItem('wms_token', body.token)
      onLogin(body.token)
    } catch {
      setError('Không thể kết nối máy chủ. Hãy kiểm tra API và thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  async function requestPasswordReset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSubmitting(true)
    try {
      const response = await fetch(apiUrl('/api/auth/password-reset'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const body: unknown = await response.json()
      if (!response.ok) throw new Error(getResponseError(body, 'Không thể gửi yêu cầu khôi phục.'))
      setNotice(typeof body === 'object' && body !== null && 'message' in body && typeof body.message === 'string'
        ? body.message
        : 'Nếu tài khoản đang hoạt động tồn tại, hướng dẫn sẽ được gửi qua email.')
      setMode('sent')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không thể kết nối máy chủ. Hãy thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  async function confirmPasswordReset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (newPassword !== passwordConfirmation) {
      setError('Mật khẩu xác nhận không khớp.')
      return
    }
    setSubmitting(true)
    try {
      const response = await fetch(apiUrl('/api/auth/password-reset/confirm'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken, newPassword }),
      })
      const body: unknown = await response.json()
      if (!response.ok) throw new Error(getResponseError(body, 'Không thể đặt lại mật khẩu.'))
      window.history.replaceState(null, '', window.location.pathname)
      setMode('login')
      setPassword('')
      setNewPassword('')
      setPasswordConfirmation('')
      setNotice('Đặt lại mật khẩu thành công. Hãy đăng nhập bằng mật khẩu mới.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không thể kết nối máy chủ. Hãy thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  const heading = mode === 'login'
    ? ['Chào mừng trở lại', 'Đăng nhập để tiếp tục vào hệ thống quản lý kho.']
    : mode === 'request' || mode === 'sent'
      ? ['Khôi phục mật khẩu', 'Nhập email tài khoản để nhận liên kết đặt lại mật khẩu.']
      : ['Đặt mật khẩu mới', 'Liên kết đặt lại chỉ sử dụng được một lần và hết hạn sau 30 phút.']

  const visualHighlights = [
    { value: '99.8%', label: 'Độ chính xác tồn kho' },
    { value: '24/7', label: 'Giám sát thời gian thực' },
    { value: '1.2k+', label: 'Mã hàng & SKU' },
  ]

  return (
    <main className="login-page">
      <div className="login-layout">
        <section className="login-visual" style={{ backgroundImage: `linear-gradient(90deg, #102c20c9 0%, #163b2b65 52%, #183b2c08 100%), url("${loginBanner}")` }}>
          <div className="login-visual-copy">
            <div className="login-visual-header">
              <span>WAREHOUSE MANAGEMENT</span>
              <span className="login-status-pill"><span className="live-dot" /> Live</span>
            </div>
            <h2>Quản lý kho hàng<br />gọn nhẹ, chính xác</h2>
            <p>Theo dõi tồn kho và vận hành trên một nền tảng.</p>
            <div className="login-highlights" aria-label="Chỉ số hoạt động chính">
              {visualHighlights.map(({ value, label }) => (
                <div key={label} className="login-stat-card">
                  <strong>{value}</strong>
                  <span>{label}</span>
                </div>
              ))}
            </div>
            <div className="login-chips" aria-label="Mô tả tính năng">
              <span>Đặt hàng</span>
              <span>Nhập/Xuất</span>
              <span>Kiểm kê</span>
            </div>
          </div>
        </section>
        <section className="login-card">
          <div className="login-brand"><span className="brand-mark"><Boxes size={21} /></span><span>khovận<span className="brand-dot">.</span></span></div>
          <div className="login-heading"><span className="login-lock"><LockKeyhole size={20} /></span><h1>{heading[0]}</h1><p>{heading[1]}</p></div>
          {mode === 'login' && <form onSubmit={submit}>
            <label className="form-label">Địa chỉ email<input autoComplete="username" type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="ten@congty.com" /></label>
            <label className="form-label">Mật khẩu<span className="password-field"><input autoComplete="current-password" type={showPassword ? 'text' : 'password'} required maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Nhập mật khẩu" /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label>
            <button className="primary-button login-submit" type="submit" disabled={submitting}>{submitting ? 'Đang xác thực...' : 'Đăng nhập'}<ChevronRight size={16} /></button>
            <button type="button" className="login-forgot" onClick={() => { setError(''); setNotice(''); setMode('request') }}>Quên mật khẩu?</button>
          </form>}
          {mode === 'request' && <form onSubmit={requestPasswordReset}>
            <label className="form-label">Địa chỉ email<input autoComplete="email" type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="ten@congty.com" /></label>
            <button className="primary-button login-submit" type="submit" disabled={submitting}>{submitting ? 'Đang gửi...' : 'Gửi liên kết khôi phục'}<ChevronRight size={16} /></button>
          </form>}
          {mode === 'reset' && <form onSubmit={confirmPasswordReset}>
            <label className="form-label">Mật khẩu mới<input autoComplete="new-password" type="password" required minLength={12} maxLength={128} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /><small className="field-hint">Ít nhất 12 ký tự, gồm chữ hoa, chữ thường, số và ký hiệu.</small></label>
            <label className="form-label">Xác nhận mật khẩu mới<input autoComplete="new-password" type="password" required minLength={12} maxLength={128} value={passwordConfirmation} onChange={(event) => setPasswordConfirmation(event.target.value)} /></label>
            <button className="primary-button login-submit" type="submit" disabled={submitting}>{submitting ? 'Đang cập nhật...' : 'Đặt lại mật khẩu'}<ChevronRight size={16} /></button>
          </form>}
          {error && <div className="login-error" role="alert">{error}</div>}
          {notice && <div className="login-info" role="status">{notice}</div>}
          {mode === 'sent' && <button type="button" className="login-back" onClick={returnToLogin}>Quay lại đăng nhập</button>}
          {(mode === 'request' || mode === 'reset') && <button type="button" className="login-back" onClick={returnToLogin}>Quay lại đăng nhập</button>}
          {mode === 'login' && <div className="login-security"><ShieldCheck size={15} /><span>Kết nối an toàn · Phiên đăng nhập tự hết hạn sau 8 giờ</span></div>}
        </section>
      </div>
      <div className="login-footer">© {new Date().getFullYear()} KhoVận · WMS v1.0.0</div>
    </main>
  )
}

type Employee = {
  Id: string
  Email: string
  DisplayName: string
  Role: string
  WarehouseName: string | null
  IsActive: boolean
  LastLoginAt: string | null
  CreatedAt: string
}

type WarehouseOption = { Id: string; Name: string }

function isEmployee(value: unknown): value is Employee {
  if (typeof value !== 'object' || value === null) return false
  return 'Id' in value && typeof value.Id === 'string' &&
    'Email' in value && typeof value.Email === 'string' &&
    'DisplayName' in value && typeof value.DisplayName === 'string' &&
    'Role' in value && typeof value.Role === 'string' &&
    'IsActive' in value && typeof value.IsActive === 'boolean' &&
    'WarehouseName' in value && (typeof value.WarehouseName === 'string' || value.WarehouseName === null) &&
    'LastLoginAt' in value && (typeof value.LastLoginAt === 'string' || value.LastLoginAt === null) &&
    'CreatedAt' in value && typeof value.CreatedAt === 'string'
}

function isWarehouseOption(value: unknown): value is WarehouseOption {
  return typeof value === 'object' && value !== null &&
    'Id' in value && typeof value.Id === 'string' &&
    'Name' in value && typeof value.Name === 'string'
}

const roleLabels: Record<string, string> = {
  Admin: 'Quản trị viên',
  WarehouseManager: 'Quản lý kho',
  WarehouseStaff: 'Nhân viên kho',
  Accountant: 'Kế toán',
  Viewer: 'Chỉ xem',
}

function PasswordChangeForm({ token, onClose, onChanged }: { token: string; onClose: () => void; onChanged: (token: string) => void }) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (newPassword !== confirmation) {
      setError('Mật khẩu xác nhận không khớp.')
      return
    }
    setSaving(true)
    try {
      const response = await fetch(apiUrl('/api/auth/password'), {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const body: unknown = await response.json()
      if (!response.ok) {
        const message = typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string'
          ? body.error : 'Không thể đổi mật khẩu.'
        throw new Error(message)
      }
      if (typeof body !== 'object' || body === null || !('token' in body) || typeof body.token !== 'string') {
        throw new Error('Phản hồi đổi mật khẩu không hợp lệ.')
      }
      onChanged(body.token)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không thể kết nối máy chủ. Hãy thử lại.')
    } finally {
      setSaving(false)
    }
  }

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}>
    <section className="create-modal account-modal" role="dialog" aria-modal="true" aria-labelledby="password-modal-title">
      <div className="modal-header"><div><span className="modal-icon"><LockKeyhole size={19} /></span><div><h2 id="password-modal-title">Đổi mật khẩu</h2><p>Chọn mật khẩu riêng và an toàn cho tài khoản</p></div></div><button className="icon-button" disabled={saving} onClick={onClose} aria-label="Đóng"><X size={19} /></button></div>
      <form onSubmit={submit}>
        <label className="form-label">Mật khẩu hiện tại<input required type="password" maxLength={128} autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label>
        <label className="form-label">Mật khẩu mới<input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /><small className="field-hint">Ít nhất 12 ký tự, gồm chữ hoa, chữ thường, số và ký hiệu.</small></label>
        <label className="form-label">Xác nhận mật khẩu mới<input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>
        {error && <div className="login-error" role="alert">{error}</div>}
        <div className="modal-actions"><button type="button" className="outline-button" disabled={saving} onClick={onClose}>Hủy</button><button type="submit" className="primary-button" disabled={saving}>{saving ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}</button></div>
      </form>
    </section>
  </div>
}

function EmployeeManagement({ token, canManageUsers, currentUserRole, currentUserId, currentWarehouseId, onNotify }: {
  token: string
  canManageUsers: boolean
  currentUserRole: string
  currentUserId: string
  currentWarehouseId: string | null
  onNotify: (message: string) => void
}) {
  const [employees, setEmployees] = useState<Employee[]>([])
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [pendingStatusId, setPendingStatusId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('WarehouseStaff')
  const [warehouseId, setWarehouseId] = useState(currentUserRole === 'WarehouseManager' ? currentWarehouseId ?? '' : '')
  const needsWarehouse = role === 'WarehouseManager' || role === 'WarehouseStaff'
  const headers = { Authorization: `Bearer ${token}` }

  async function loadEmployees() {
    setLoading(true)
    setLoadError('')
    try {
      const [usersResponse, warehousesResponse] = await Promise.all([
        fetch(apiUrl('/api/users'), { headers }),
        fetch(apiUrl('/api/warehouses'), { headers }),
      ])
      const usersBody: unknown = await usersResponse.json()
      const warehousesBody: unknown = await warehousesResponse.json()
      if (!usersResponse.ok) {
        const message = typeof usersBody === 'object' && usersBody !== null && 'error' in usersBody && typeof usersBody.error === 'string'
          ? usersBody.error : 'Không thể tải danh sách nhân viên.'
        throw new Error(message)
      }
      if (!warehousesResponse.ok) throw new Error('Không thể tải danh sách kho.')
      if (typeof usersBody !== 'object' || usersBody === null || !('data' in usersBody) ||
          !Array.isArray(usersBody.data) || !usersBody.data.every(isEmployee)) {
        throw new Error('Dữ liệu nhân viên trả về không hợp lệ.')
      }
      if (typeof warehousesBody !== 'object' || warehousesBody === null || !('data' in warehousesBody) ||
          !Array.isArray(warehousesBody.data) || !warehousesBody.data.every(isWarehouseOption)) {
        throw new Error('Dữ liệu kho hàng trả về không hợp lệ.')
      }
      setEmployees(usersBody.data)
      setWarehouses(warehousesBody.data)
    } catch (requestError) {
      setLoadError(requestError instanceof Error ? requestError.message : 'Không thể tải dữ liệu nhân viên.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadEmployees() }, [token])

  async function createAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const formData = new FormData(event.currentTarget)
      const submittedRole = formData.get('role')
      const roleValue = typeof submittedRole === 'string' ? submittedRole : ''
      const warehouseRole = roleValue === 'WarehouseManager' || roleValue === 'WarehouseStaff'
      const value = (key: string) => {
        const fieldValue = formData.get(key)
        return typeof fieldValue === 'string' ? fieldValue : ''
      }
      const response = await fetch(apiUrl('/api/users'), {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: value('email'),
          displayName: value('displayName'),
          password: value('password'),
          role: roleValue,
          warehouseId: warehouseRole ? value('warehouseId') || null : null,
        }),
      })
      const body: unknown = await response.json()
      if (!response.ok) {
        const message = typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string'
          ? body.error : 'Không thể tạo tài khoản.'
        setError(message)
        return
      }
      setShowForm(false)
      setDisplayName('')
      setEmail('')
      setPassword('')
      setRole('WarehouseStaff')
      setWarehouseId(currentUserRole === 'WarehouseManager' ? currentWarehouseId ?? '' : '')
      onNotify('Đã tạo tài khoản nhân viên')
      await loadEmployees()
    } catch {
      setError('Không thể kết nối máy chủ. Hãy thử lại.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleAccountStatus(employee: Employee) {
    const isActive = !employee.IsActive
    const action = isActive ? 'kích hoạt lại' : 'ngừng'
    if (!window.confirm(`Bạn có chắc muốn ${action} tài khoản ${employee.DisplayName}?`)) return
    setPendingStatusId(employee.Id)
    try {
      const response = await fetch(apiUrl(`/api/users/${employee.Id}`), {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive }),
      })
      const body: unknown = await response.json()
      if (!response.ok) {
        const message = typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string'
          ? body.error : 'Không thể cập nhật trạng thái tài khoản.'
        throw new Error(message)
      }
      onNotify(isActive ? 'Đã kích hoạt tài khoản' : 'Đã ngừng tài khoản')
      await loadEmployees()
    } catch (requestError) {
      onNotify(requestError instanceof Error ? requestError.message : 'Không thể cập nhật trạng thái tài khoản.')
    } finally {
      setPendingStatusId(null)
    }
  }

  return (
    <div className="employee-page">
      <div className="module-demo-notice"><strong>Quản lý tài khoản:</strong> quản trị viên quản lý toàn hệ thống; quản lý kho chỉ quản lý nhân viên thuộc kho được gán. Mật khẩu ban đầu cần được gửi bảo mật.</div>
      <div className="employee-toolbar">
        <div><strong>{employees.length}</strong><span> tài khoản</span><small>· Vai trò được giới hạn theo quyền truy cập</small></div>
        {canManageUsers && <button className="primary-button" onClick={() => {
          setError('')
          setRole('WarehouseStaff')
          setWarehouseId(currentUserRole === 'WarehouseManager' ? currentWarehouseId ?? '' : '')
          setShowForm(true)
        }}><UserPlus size={16} /> Tạo tài khoản</button>}
      </div>
      <section className="panel employee-panel">
        {loading ? <div className="employee-state">Đang tải danh sách tài khoản...</div> : loadError ? (
          <div className="employee-state employee-error"><strong>{loadError}</strong><button className="outline-button" onClick={() => void loadEmployees()}>Thử lại</button></div>
        ) : employees.length === 0 ? <div className="employee-state">Chưa có tài khoản nhân viên.</div> : (
          <div className="table-scroll"><table className="employee-table"><thead><tr><th>NHÂN VIÊN</th><th>VAI TRÒ</th><th>KHO</th><th>TRẠNG THÁI</th><th>ĐĂNG NHẬP GẦN NHẤT</th>{canManageUsers && <th>THAO TÁC</th>}</tr></thead><tbody>
            {employees.map((employee) => <tr key={employee.Id}>
              <td><span className="employee-identity"><span className="user-avatar">{employee.DisplayName.split(/\s+/).slice(-1)[0]?.slice(0, 2).toLocaleUpperCase('vi')}</span><span><strong>{employee.DisplayName}</strong><small>{employee.Email}</small></span></span></td>
              <td><span className={`role-pill ${employee.Role === 'Admin' ? 'role-admin' : ''}`}>{roleLabels[employee.Role] ?? employee.Role}</span></td>
              <td>{employee.WarehouseName ?? '—'}</td>
              <td><span className={`status-badge ${employee.IsActive ? 'approved' : 'danger'}`}><i />{employee.IsActive ? 'Đang hoạt động' : 'Đã ngừng'}</span></td>
              <td>{employee.LastLoginAt ? new Date(employee.LastLoginAt).toLocaleString('vi-VN') : 'Chưa đăng nhập'}</td>
              {canManageUsers && <td>{employee.Id !== currentUserId && <button className="row-action" disabled={pendingStatusId === employee.Id} onClick={() => void toggleAccountStatus(employee)} title={employee.IsActive ? 'Ngừng tài khoản' : 'Kích hoạt tài khoản'} aria-label={`${employee.IsActive ? 'Ngừng' : 'Kích hoạt'} tài khoản ${employee.DisplayName}`}>
                {pendingStatusId === employee.Id ? <Settings2 size={14} className="spinning" /> : employee.IsActive ? <LockKeyhole size={14} /> : <Check size={14} />}
              </button>}</td>}
            </tr>)}
          </tbody></table></div>
        )}
      </section>

      {showForm && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setShowForm(false) }}>
        <section className="create-modal account-modal" role="dialog" aria-modal="true" aria-labelledby="account-modal-title">
          <div className="modal-header"><div><span className="modal-icon"><UserPlus size={19} /></span><div><h2 id="account-modal-title">Tạo tài khoản nhân viên</h2><p>Cấp quyền truy cập cho thành viên mới</p></div></div><button className="icon-button" disabled={saving} onClick={() => setShowForm(false)} aria-label="Đóng"><X size={19} /></button></div>
          <form onSubmit={createAccount}>
            <label className="form-label">Họ và tên<input name="displayName" required minLength={2} maxLength={150} value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Nguyễn Văn An" /></label>
            <label className="form-label">Email đăng nhập<input name="email" required type="email" maxLength={254} autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nhanvien@congty.com" /></label>
            <label className="form-label">Mật khẩu ban đầu<input name="password" required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Ít nhất 12 ký tự, gồm chữ hoa, số và ký hiệu" /><small className="field-hint">Yêu cầu: chữ hoa, chữ thường, số và ký hiệu.</small></label>
            <label className="form-label">Vai trò<select name="role" value={role} onChange={(event) => { setRole(event.target.value); setWarehouseId(currentUserRole === 'WarehouseManager' ? currentWarehouseId ?? '' : ''); setError('') }}>
              <option value="WarehouseStaff">Nhân viên kho</option>
              {currentUserRole === 'Admin' && <><option value="WarehouseManager">Quản lý kho</option><option value="Accountant">Kế toán</option><option value="Viewer">Chỉ xem</option><option value="Admin">Quản trị viên</option></>}
            </select></label>
            {needsWarehouse && <label className="form-label">Kho được phân công<select name="warehouseId" required value={warehouseId} onChange={(event) => { setWarehouseId(event.target.value); setError('') }}><option value="">Chọn kho</option>{warehouses.map((warehouse) => <option key={warehouse.Id} value={warehouse.Id}>{warehouse.Name}</option>)}</select><small className="field-hint">Bắt buộc với nhân viên kho và quản lý kho.</small></label>}
            {error && <div className="login-error" role="alert">{error}</div>}
            <div className="modal-note"><ShieldCheck size={16} /><span>Tài khoản sẽ được ghi nhận vào nhật ký. Không gửi mật khẩu qua kênh không an toàn.</span></div>
            <div className="modal-actions"><button type="button" className="outline-button" disabled={saving} onClick={() => setShowForm(false)}>Hủy</button><button type="submit" className="primary-button" disabled={saving}><UserPlus size={15} />{saving ? 'Đang tạo...' : 'Tạo tài khoản'}</button></div>
          </form>
        </section>
      </div>}
    </div>
  )
}

export default App
