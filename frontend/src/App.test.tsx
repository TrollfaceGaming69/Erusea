import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import App from './App'
import * as api from './lib/api'
import {
  ApiError,
  type ApiApplicant,
  type ApiCategory,
  type ApiEmployee,
  type ApiProduct,
  type ApiStore,
  type ApiUser,
} from './lib/api'

vi.mock('./lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./lib/api')>()
  return {
    ...actual,
    registerAdmin: vi.fn(),
    loginAdmin: vi.fn(),
    createStore: vi.fn(),
    fetchApplicants: vi.fn(),
    approveApplicant: vi.fn(),
    declineApplicant: vi.fn(),
    fetchEmployees: vi.fn(),
    updateEmployee: vi.fn(),
    registerEmployee: vi.fn(),
    loginEmployee: vi.fn(),
    logoutAdmin: vi.fn(),
    logoutEmployee: vi.fn(),
    fetchAdminMe: vi.fn(),
    fetchMe: vi.fn(),
    fetchTransactionSummary: vi.fn(),
    fetchTransactions: vi.fn(),
    fetchTransaction: vi.fn(),
    createTransaction: vi.fn(),
    fetchCategories: vi.fn(),
    createCategory: vi.fn(),
    updateCategory: vi.fn(),
    deleteCategory: vi.fn(),
    fetchProducts: vi.fn(),
    createProduct: vi.fn(),
    updateProduct: vi.fn(),
    deleteProduct: vi.fn(),
  }
})

/** The categories and products the fake API holds during one test. */
let inventory: { categories: ApiCategory[]; products: ApiProduct[]; nextId: number }

/**
 * Answer the inventory endpoints from memory, the way the backend would, so
 * a test can add, edit and delete through the overlays.
 */
const fakeInventoryServer = (categories: ApiCategory[] = [], products: ApiProduct[] = []) => {
  inventory = { categories: [...categories], products: [...products], nextId: 100 }
  const byId = <T extends { id: number }>(items: T[], id: number) => {
    const item = items.find((existing) => existing.id === id)
    if (!item) throw new ApiError(404, 'Not found')
    return item
  }

  vi.mocked(api.fetchCategories).mockImplementation(async () => [...inventory.categories])
  vi.mocked(api.fetchProducts).mockImplementation(async () => [...inventory.products])
  vi.mocked(api.createCategory).mockImplementation(async (input) => {
    const category = {
      id: inventory.nextId++,
      category_name: input.category_name ?? '',
      unit: input.unit ?? '',
      desc: input.desc ?? null,
      img_url: null,
    }
    inventory.categories.push(category)
    return category
  })
  vi.mocked(api.updateCategory).mockImplementation(async (id, input) => {
    const category = byId(inventory.categories, id)
    Object.assign(category, {
      category_name: input.category_name ?? category.category_name,
      unit: input.unit ?? category.unit,
      desc: input.desc === undefined ? category.desc : input.desc,
    })
    return { ...category }
  })
  vi.mocked(api.deleteCategory).mockImplementation(async (id) => {
    byId(inventory.categories, id)
    inventory.categories = inventory.categories.filter((category) => category.id !== id)
    inventory.products = inventory.products.filter((product) => product.id_cat !== id)
    return null
  })
  vi.mocked(api.createProduct).mockImplementation(async (input) => {
    const product = {
      id: inventory.nextId++,
      id_cat: input.id_cat ?? 0,
      product_name: input.product_name ?? '',
      desc: input.desc ?? null,
      img_url: null,
      price: input.price ?? 0,
      stock: input.stock ?? 0,
      measurement_unit: input.measurement_unit ?? '',
    }
    inventory.products.push(product)
    return product
  })
  vi.mocked(api.updateProduct).mockImplementation(async (id, input) => {
    const product = byId(inventory.products, id)
    Object.assign(product, {
      id_cat: input.id_cat ?? product.id_cat,
      product_name: input.product_name ?? product.product_name,
      price: input.price ?? product.price,
      stock: input.stock ?? product.stock,
      measurement_unit: input.measurement_unit ?? product.measurement_unit,
      desc: input.desc === undefined ? product.desc : input.desc,
    })
    return { ...product }
  })
  vi.mocked(api.deleteProduct).mockImplementation(async (id) => {
    byId(inventory.products, id)
    inventory.products = inventory.products.filter((product) => product.id !== id)
    return null
  })
}

const category = (id: number, category_name: string): ApiCategory => ({
  id,
  category_name,
  unit: 'pcs',
  desc: null,
  img_url: null,
})

const product = (id: number, product_name: string, id_cat: number, price: number, stock: number): ApiProduct => ({
  id,
  id_cat,
  product_name,
  desc: null,
  img_url: null,
  price,
  stock,
  measurement_unit: 'pcs',
})

/** A grocery store's inventory for the transaction and payment tests. */
const storeCategories = [
  category(1, 'Staples'),
  category(2, 'Noodles'),
  category(3, 'Seasonings'),
  category(4, 'Bakery'),
  category(5, 'Dairy'),
]

const storeProducts = [
  product(1, 'Croissant butter filling', 4, 45000, 20),
  product(2, 'Aqua 600Ml', 1, 5000, 48),
  product(3, 'Brown bread 400g', 4, 37800, 15),
  product(6, 'Indomie Goreng', 2, 3000, 0),
  product(7, 'Susu ultra 1L', 5, 27800, 24),
  product(8, 'Maestro mayones 200g', 3, 14300, 16),
  product(9, 'Ciabatta 500g', 4, 6500, 3),
  product(10, 'Burnt cheesecake 1 slice', 4, 22500, 5),
  product(19, 'Mie Sedaap Goreng', 2, 3500, 30),
]

/** Wait until the inventory has loaded and its skeletons are gone. */
const waitForInventory = () =>
  waitFor(() => expect(screen.queryAllByText(/^Loading (categories|products)$/)).toHaveLength(0))

const store: ApiStore = {
  id: 1,
  store_name: 'Toko Erusea',
  store_code: 'erusea-123',
  store_category: 'Grocery',
  currency: 'IDR',
}

const budi: ApiEmployee = {
  id: 7,
  name: 'Budi Santoso',
  email: 'budi@ambashop.id',
  role: 'Cashier',
  phone_num: '+62 812-3456-789',
  status: 'Active',
  joined_at: '2026-11-30T09:00:00.000000Z',
  shifts: [{ day: 'Monday', start_time: '08:00', end_time: '16:00' }],
  permissions: ['Manage Transaction'],
  attendance: [
    { date: '2026-12-01', check_in: '08:10', check_out: null, status: 'late' },
    { date: '2026-11-30', check_in: null, check_out: null, status: 'absent' },
  ],
}

const siti: ApiApplicant = {
  id: 3,
  name: 'Siti Aminah',
  email: 'siti@erusea.test',
  applied_at: '2026-12-01T08:00:00.000000Z',
}

const rina: ApiApplicant = {
  id: 4,
  name: 'Rina Wati',
  email: 'rina@erusea.test',
  applied_at: '2026-12-01T08:30:00.000000Z',
}

const pendingSiti: ApiUser = {
  id: 3,
  name: 'Siti Aminah',
  email: 'siti@erusea.test',
  status: 'pending',
  role: null,
  phone_num: null,
  permissions: [],
  store,
}

/** Open the login form for an admin (type=admin) or an employee (type=user). */
const openLoginForm = async (user: UserEvent, type: 'admin' | 'user') => {
  window.history.pushState({}, '', `/login?type=${type}`)
  render(<App />)
  await user.click(screen.getByRole('button', { name: 'Sign in here' }))
}

const fillEmployeeRegistration = async (user: UserEvent, storeCode = 'erusea-123') => {
  await user.type(screen.getByLabelText(/name/i), 'Siti Aminah')
  await user.type(screen.getByLabelText(/email/i), 'siti@erusea.test')
  await user.click(screen.getByRole('button', { name: 'Next' }))
  await user.type(screen.getByLabelText(/^password/i), 'secret123!')
  await user.type(screen.getByLabelText(/confirm password/i), 'secret123!')
  await user.click(screen.getByRole('button', { name: 'Next' }))
  await user.type(screen.getByLabelText(/verification code/i), storeCode)
}

describe('App', () => {
  beforeEach(() => {
    sessionStorage.clear()
    window.history.pushState({}, '', '/')
    vi.resetAllMocks()
    vi.mocked(api.fetchEmployees).mockResolvedValue([])
    vi.mocked(api.fetchApplicants).mockResolvedValue([])
    vi.mocked(api.fetchAdminMe).mockResolvedValue({ id: 1, name: 'Admin Owner', email: 'budi@ambashop.id', store })
    vi.mocked(api.fetchMe).mockResolvedValue({ ...pendingSiti, status: 'approved', permissions: [] })
    vi.mocked(api.fetchTransactionSummary).mockResolvedValue({ today_total: 0, today_count: 0, recent: [] })
    vi.mocked(api.fetchTransactions).mockResolvedValue({
      data: [],
      meta: { current_page: 1, last_page: 1, per_page: 6, total: 0 },
    })
    vi.mocked(api.createTransaction).mockImplementation(async (order) => ({
      code: order.transaction_code,
      transaction_date: '2026-12-10T10:00:00Z',
      payment_method: order.payment_method,
      cashier_name: 'Siti Aminah',
      subtotal: Math.round(order.total / 1.11),
      tax: order.total - Math.round(order.total / 1.11),
      total: order.total,
      items: order.items.map((item, idx) => {
        const prod = inventory.products.find((p) => p.id === item.id_product)
        const unitPrice = prod?.price ?? 0
        return {
          name: prod?.product_name ?? `Item ${idx}`,
          unit: prod?.measurement_unit ?? 'pcs',
          unit_price: unitPrice,
          quantity: item.quantity,
          subtotal: unitPrice * item.quantity,
          img_url: prod?.img_url ?? null,
        }
      }),
    }))
    fakeInventoryServer()
  })

  it('opens the transaction page from the employee dashboard', async () => {
    sessionStorage.setItem('role', 'user')
    window.history.pushState({}, '', '/dashboard')
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: 'Start a new transaction' }))
    expect(window.location.pathname).toBe('/transactions')
    expect(await screen.findByRole('heading', { name: 'Order List' })).toBeInTheDocument()
  })

  it('renders landing page on initial load and allows navigation to registration', async () => {
    const user = userEvent.setup()
    render(<App />)

    expect(
      screen.getByRole('heading', {
        name: /the most complete site for you to manage and monitor your business/i,
      })
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Registration for Admin' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Registration for Employee' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Registration for Admin' }))
    expect(screen.getByRole('heading', { name: 'Register', level: 1 })).toBeInTheDocument()
    expect(screen.getByText(/this account will be registered as/i)).toBeInTheDocument()
    expect(screen.getByText('Admin')).toBeInTheDocument()
  })

  it('registers a new admin through the API and sends them to store creation', async () => {
    vi.mocked(api.registerAdmin).mockResolvedValue({ id: 1, name: 'Budi Santoso', email: 'budi@ambashop.id', store: null })
    window.history.pushState({}, '', '/login?type=admin')
    const user = userEvent.setup()
    render(<App />)

    await user.type(screen.getByLabelText(/name/i), 'Budi Santoso')
    await user.type(screen.getByLabelText(/email/i), ' budi@ambashop.id ')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.type(screen.getByLabelText(/^password/i), 'secret123!')
    await user.type(screen.getByLabelText(/confirm password/i), 'secret123!')
    await user.click(screen.getByRole('button', { name: 'Register' }))

    expect(await screen.findByRole('heading', { name: 'Complete your store info' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/store-creation')
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument()
    expect(sessionStorage.getItem('role')).toBe('admin')
    expect(api.registerAdmin).toHaveBeenCalledWith({
      name: 'Budi Santoso',
      email: 'budi@ambashop.id',
      password: 'secret123!',
      password_confirmation: 'secret123!',
    })
  })

  it('shows an email the API rejects back on the first register step', async () => {
    vi.mocked(api.registerAdmin).mockRejectedValue(
      new ApiError(422, 'This email is already registered', { email: 'This email is already registered' })
    )
    window.history.pushState({}, '', '/login?type=admin')
    const user = userEvent.setup()
    render(<App />)

    await user.type(screen.getByLabelText(/name/i), 'Budi Santoso')
    await user.type(screen.getByLabelText(/email/i), 'budi@ambashop.id')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.type(screen.getByLabelText(/^password/i), 'secret123!')
    await user.type(screen.getByLabelText(/confirm password/i), 'secret123!')
    await user.click(screen.getByRole('button', { name: 'Register' }))

    expect(await screen.findByText('This email is already registered')).toBeInTheDocument()
    expect(screen.getByLabelText(/email/i)).toHaveValue('budi@ambashop.id')
    expect(window.location.pathname).toBe('/login')
    expect(sessionStorage.getItem('role')).toBeNull()
  })

  it('shows the waiting for approval screen after an employee registers', async () => {
    vi.mocked(api.registerEmployee).mockResolvedValue(pendingSiti)
    window.history.pushState({}, '', '/login?type=user')
    const user = userEvent.setup()
    render(<App />)

    await fillEmployeeRegistration(user)
    await user.click(screen.getByRole('button', { name: 'Register' }))

    expect(await screen.findByRole('heading', { name: 'Waiting for approval' })).toBeInTheDocument()
    expect(screen.getByText('Toko Erusea')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/login')
    expect(sessionStorage.getItem('role')).toBeNull()
    expect(api.registerEmployee).toHaveBeenCalledWith({
      name: 'Siti Aminah',
      email: 'siti@erusea.test',
      password: 'secret123!',
      password_confirmation: 'secret123!',
      store_code: 'erusea-123',
    })

    // Back to login keeps the email, ready for when the admin approves them
    await user.click(screen.getByRole('button', { name: 'Back to login' }))
    expect(screen.getByRole('heading', { name: 'Login', level: 1 })).toBeInTheDocument()
    expect(screen.getByLabelText(/email/i)).toHaveValue('siti@erusea.test')
    expect(screen.getByLabelText(/password/i)).toHaveValue('')
  })

  it('shows store code and email errors from the API on their register steps', async () => {
    vi.mocked(api.registerEmployee)
      .mockRejectedValueOnce(new ApiError(422, 'No store uses this code', { store_code: 'No store uses this code' }))
      .mockRejectedValueOnce(new ApiError(422, 'This email is already registered', { email: 'This email is already registered' }))
    window.history.pushState({}, '', '/login?type=user')
    const user = userEvent.setup()
    render(<App />)

    await fillEmployeeRegistration(user, 'wrong-123')
    await user.click(screen.getByRole('button', { name: 'Register' }))
    expect(await screen.findByText('No store uses this code')).toBeInTheDocument()
    expect(screen.getByLabelText(/verification code/i)).toHaveValue('wrong-123')

    await user.click(screen.getByRole('button', { name: 'Register' }))
    expect(await screen.findByText('This email is already registered')).toBeInTheDocument()
    expect(screen.getByLabelText(/name/i)).toHaveValue('Siti Aminah')
    expect(screen.queryByRole('heading', { name: 'Waiting for approval' })).not.toBeInTheDocument()
  })

  it('logs an admin in with their email and opens store creation until they have a store', async () => {
    vi.mocked(api.loginAdmin).mockResolvedValue({ id: 1, name: 'Budi Santoso', email: 'budi@ambashop.id', store: null })
    const user = userEvent.setup()
    await openLoginForm(user, 'admin')

    expect(screen.queryByLabelText(/name/i)).not.toBeInTheDocument()
    await user.type(screen.getByLabelText(/email/i), 'budi@ambashop.id')
    await user.type(screen.getByLabelText(/password/i), 'secret123!')
    await user.click(screen.getByLabelText('Remember me'))
    await user.click(screen.getByRole('button', { name: 'Login' }))

    expect(await screen.findByRole('heading', { name: 'Complete your store info' })).toBeInTheDocument()
    expect(sessionStorage.getItem('role')).toBe('admin')
    expect(api.loginAdmin).toHaveBeenCalledWith({ email: 'budi@ambashop.id', password: 'secret123!', remember: true })
  })

  it('sends an admin who has a store to the dashboard after logging in', async () => {
    vi.mocked(api.loginAdmin).mockResolvedValue({ id: 1, name: 'Budi Santoso', email: 'budi@ambashop.id', store })
    const user = userEvent.setup()
    await openLoginForm(user, 'admin')

    await user.type(screen.getByLabelText(/email/i), 'budi@ambashop.id')
    await user.type(screen.getByLabelText(/password/i), 'secret123!')
    await user.click(screen.getByRole('button', { name: 'Login' }))

    expect(await screen.findByRole('heading', { name: "Today's Sale" })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/dashboard')
  })

  it('checks the login form before calling the API and shows a wrong password from the API', async () => {
    vi.mocked(api.loginAdmin).mockRejectedValue(
      new ApiError(422, 'The email or password is incorrect', { email: 'The email or password is incorrect' })
    )
    const user = userEvent.setup()
    await openLoginForm(user, 'admin')

    await user.click(screen.getByRole('button', { name: 'Login' }))
    expect(screen.getByText('Email is required')).toBeInTheDocument()
    expect(screen.getByText('Password is required')).toBeInTheDocument()

    await user.type(screen.getByLabelText(/email/i), 'budi')
    await user.click(screen.getByRole('button', { name: 'Login' }))
    expect(screen.getByText('Please enter a valid email address')).toBeInTheDocument()
    expect(api.loginAdmin).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText(/email/i), '@ambashop.id')
    await user.type(screen.getByLabelText(/password/i), 'wrong-password1!')
    await user.click(screen.getByRole('button', { name: 'Login' }))
    expect(await screen.findByText('The email or password is incorrect')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/login')
  })

  it('tells a pending employee that the admin still has to approve them', async () => {
    vi.mocked(api.loginEmployee).mockRejectedValue(new ApiError(403, "Your account is waiting for the store admin's approval."))
    const user = userEvent.setup()
    await openLoginForm(user, 'user')

    await user.type(screen.getByLabelText(/email/i), 'siti@erusea.test')
    await user.type(screen.getByLabelText(/password/i), 'secret123!')
    await user.click(screen.getByRole('button', { name: 'Login' }))

    expect(await screen.findByRole('alert')).toHaveTextContent("Your account is waiting for the store admin's approval.")
    expect(window.location.pathname).toBe('/login')
    expect(sessionStorage.getItem('role')).toBeNull()
  })

  it('sends an approved employee to their dashboard after logging in', async () => {
    vi.mocked(api.loginEmployee).mockResolvedValue({ ...pendingSiti, status: 'approved', role: 'Cashier' })
    const user = userEvent.setup()
    await openLoginForm(user, 'user')

    await user.type(screen.getByLabelText(/email/i), 'siti@erusea.test')
    await user.type(screen.getByLabelText(/password/i), 'secret123!')
    await user.click(screen.getByRole('button', { name: 'Login' }))

    expect(await screen.findByRole('button', { name: 'Start a new transaction' })).toBeInTheDocument()
    expect(sessionStorage.getItem('role')).toBe('user')
    expect(api.fetchEmployees).not.toHaveBeenCalled()
  })

  it('opens the inventory page from the admin dashboard', async () => {
    sessionStorage.setItem('role', 'admin')
    window.history.pushState({}, '', '/dashboard')
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: 'Manage Inventory' }))
    expect(window.location.pathname).toBe('/inventory')
    expect(await screen.findByRole('heading', { name: 'Add or manage inventory' })).toBeInTheDocument()
  })

  it('logs an admin out from the navbar and opens the admin login form', async () => {
    vi.mocked(api.logoutAdmin).mockResolvedValue(null)
    sessionStorage.setItem('role', 'admin')
    window.history.pushState({}, '', '/dashboard')
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: 'Logout' }))

    expect(await screen.findByRole('heading', { name: 'Login', level: 1 })).toBeInTheDocument()
    expect(api.logoutAdmin).toHaveBeenCalledOnce()
    expect(api.logoutEmployee).not.toHaveBeenCalled()
    expect(window.location.pathname).toBe('/login')
    expect(window.location.search).toBe('?type=admin&mode=login')
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument()
    expect(sessionStorage.getItem('role')).toBeNull()
  })

  it('logs an employee out from the navbar and opens the employee login form', async () => {
    vi.mocked(api.logoutEmployee).mockResolvedValue(null)
    sessionStorage.setItem('role', 'user')
    window.history.pushState({}, '', '/dashboard')
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: 'Logout' }))

    expect(await screen.findByRole('heading', { name: 'Login', level: 1 })).toBeInTheDocument()
    expect(api.logoutEmployee).toHaveBeenCalledOnce()
    expect(api.logoutAdmin).not.toHaveBeenCalled()
    expect(window.location.search).toBe('?type=user&mode=login')
    expect(sessionStorage.getItem('role')).toBeNull()
  })

  it('counts an already ended session as logged out', async () => {
    vi.mocked(api.logoutAdmin).mockRejectedValue(new ApiError(401, 'You need to log in as an admin first.'))
    sessionStorage.setItem('role', 'admin')
    window.history.pushState({}, '', '/inventory')
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: 'Logout' }))

    expect(await screen.findByRole('heading', { name: 'Login', level: 1 })).toBeInTheDocument()
    expect(sessionStorage.getItem('role')).toBeNull()
  })

  it('stays logged in and shows an error when logging out fails', async () => {
    vi.mocked(api.logoutAdmin).mockRejectedValue(
      new ApiError(null, "Couldn't reach the server. Check your connection and try again.")
    )
    sessionStorage.setItem('role', 'admin')
    window.history.pushState({}, '', '/dashboard')
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: 'Logout' }))

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't log out. Please try again.")
    expect(window.location.pathname).toBe('/dashboard')
    expect(sessionStorage.getItem('role')).toBe('admin')
    expect(screen.getByRole('button', { name: 'Logout' })).toBeEnabled()
  })

  it('shows empty states on a new admin dashboard and lists active employees', async () => {
    sessionStorage.setItem('role', 'admin')
    vi.mocked(api.fetchEmployees).mockResolvedValue([
      budi,
      { ...budi, id: 8, name: 'Rina Wati', email: 'rina@ambashop.id', status: 'Inactive' },
    ])
    window.history.pushState({}, '', '/dashboard')
    render(<App />)

    expect(await screen.findByText('Rp 0')).toBeInTheDocument()
    expect(screen.getByText('No items are out of stock.')).toBeInTheDocument()
    expect(screen.getByText('No items are running low.')).toBeInTheDocument()
    expect(screen.queryByText(/please restock/i)).not.toBeInTheDocument()
    expect(screen.getByText('No transactions yet. Completed sales will appear here.')).toBeInTheDocument()

    expect(await screen.findByText('Budi Santoso')).toBeInTheDocument()
    expect(screen.getByText('1 active')).toBeInTheDocument()
    expect(screen.queryByText('Rina Wati')).not.toBeInTheDocument()
  })

  it('renders an accessible dashboard with working navigation when visiting /dashboard', async () => {
    sessionStorage.setItem('role', 'admin')
    window.history.pushState({}, '', '/dashboard')
    const user = userEvent.setup()
    render(<App />)

    expect(await screen.findByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument()
    expect(screen.getByText('manage transactions and view history')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: "Today's Sale" })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')

    await user.click(screen.getByRole('link', { name: 'Transaction' }))
    expect(window.location.pathname).toBe('/transaction-history')
    expect(await screen.findByRole('heading', { name: 'Transaction History' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Inventory' }))
    expect(await screen.findByRole('heading', { name: 'Add or manage inventory' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Inventory' })).toHaveAttribute('aria-current', 'page')
    await waitForInventory()

    await user.click(screen.getByRole('button', { name: /add new category \+/i }))
    await user.type(screen.getByLabelText(/name/i), 'Bakery')
    await user.type(screen.getByLabelText(/unit/i), 'piece')
    await user.click(screen.getByRole('button', { name: 'Add Category' }))

    await user.click(await screen.findByRole('link', { name: 'Open Bakery category' }))
    expect(await screen.findByRole('heading', { name: 'Bakery', level: 1 })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument()
  })

  it('adds a new category from Inventory and a new product from Category', async () => {
    sessionStorage.setItem('role', 'admin')
    window.history.pushState({}, '', '/inventory')
    const user = userEvent.setup()
    render(<App />)
    await waitForInventory()

    // Add a new category
    await user.click(await screen.findByRole('button', { name: /add new category \+/i }))
    expect(screen.getByRole('heading', { name: 'Add Category', level: 1 })).toBeInTheDocument()

    await user.type(screen.getByLabelText(/name/i), 'Beverages')
    await user.type(screen.getByLabelText(/unit/i), 'bottle')
    await user.click(screen.getByRole('button', { name: 'Add Category' }))

    // Inventory page updates with the category the API saved
    expect(await screen.findByRole('link', { name: 'Open Beverages category' })).toBeInTheDocument()
    expect(api.createCategory).toHaveBeenCalledWith({
      category_name: 'Beverages',
      unit: 'bottle',
      desc: null,
      image: undefined,
      remove_image: undefined,
    })

    // Open the new category and verify empty state before adding a product
    await user.click(screen.getByRole('link', { name: 'Open Beverages category' }))
    expect(screen.getByRole('heading', { name: 'Beverages', level: 1 })).toBeInTheDocument()
    expect(screen.getByText('the products will be displayed here')).toBeInTheDocument()
    expect(screen.queryByText('Out of stock')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add new product' }))
    expect(screen.getByRole('heading', { name: 'Add Product', level: 1 })).toBeInTheDocument()

    await user.type(screen.getByLabelText(/name/i), 'Matcha Latte')
    await user.type(screen.getByLabelText(/price/i), '18000')
    await user.type(screen.getByLabelText(/unit/i), 'bottle')
    await user.click(screen.getByRole('button', { name: 'Increase stock' }))
    await user.click(screen.getByRole('button', { name: 'Increase stock' }))
    await user.click(screen.getByRole('button', { name: 'Add Product' }))

    // Category page updates with the product the API saved
    expect(await screen.findByText('Matcha Latte')).toBeInTheDocument()
    expect(api.createProduct).toHaveBeenCalledWith(
      expect.objectContaining({ product_name: 'Matcha Latte', price: 18000, stock: 2, measurement_unit: 'bottle' })
    )
    expect(screen.getByText('Rp 18.000')).toBeInTheDocument()
    expect(screen.getByText('2 in stock')).toBeInTheDocument()

    // Navigating back to Inventory reflects the updated product count
    await user.click(screen.getByRole('link', { name: 'Back to inventory' }))
    expect(screen.getByRole('link', { name: 'Open Beverages category' })).toHaveTextContent('1Product types')

    // Edit the Beverages category
    await user.click(screen.getByRole('button', { name: 'Edit Beverages category' }))
    expect(screen.getByRole('heading', { name: 'Edit Category', level: 1 })).toBeInTheDocument()
    const categoryNameInput = screen.getByLabelText(/name/i)
    expect(categoryNameInput).toHaveValue('Beverages')
    await user.clear(categoryNameInput)
    await user.type(categoryNameInput, 'Drinks')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    expect(await screen.findByRole('link', { name: 'Open Drinks category' })).toBeInTheDocument()

    // Open Drinks category and edit Matcha Latte
    await user.click(screen.getByRole('link', { name: 'Open Drinks category' }))
    await user.click(screen.getByRole('button', { name: 'Edit Matcha Latte' }))
    expect(screen.getByRole('heading', { name: 'Edit Product', level: 1 })).toBeInTheDocument()
    const productNameInput = screen.getByLabelText(/name/i)
    expect(productNameInput).toHaveValue('Matcha Latte')
    await user.clear(productNameInput)
    await user.type(productNameInput, 'Iced Matcha')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    expect(await screen.findByText('Iced Matcha')).toBeInTheDocument()
    expect(screen.queryByText('Matcha Latte')).not.toBeInTheDocument()

    // The dashboard warns about the product's low stock
    await user.click(screen.getByRole('link', { name: 'Back to inventory' }))
    await user.click(screen.getByRole('link', { name: 'Dashboard' }))
    expect(screen.getByText('Some items are running low, please restock soon.')).toBeInTheDocument()
    expect(screen.getByText('Iced Matcha')).toBeInTheDocument()
    expect(screen.getByText('2 left')).toBeInTheDocument()
    expect(screen.getByText('No items are out of stock.')).toBeInTheDocument()
  })

  it('keeps the inventory after the page reloads, because it comes from the API', async () => {
    sessionStorage.setItem('role', 'admin')
    fakeInventoryServer([category(1, 'Bakery')], [product(1, 'Croissant', 1, 45000, 3)])
    window.history.pushState({}, '', '/inventory')
    const { unmount } = render(<App />)

    expect(await screen.findByRole('link', { name: 'Open Bakery category' })).toHaveTextContent('1Product types')
    unmount()

    // A reload starts with an empty page and asks the API again
    render(<App />)
    expect(await screen.findByRole('link', { name: 'Open Bakery category' })).toHaveTextContent('3Total inventory')
    expect(api.fetchCategories).toHaveBeenCalledTimes(2)
    expect(api.fetchProducts).toHaveBeenCalledTimes(2)
  })

  it('loads the inventory once while moving between its pages', async () => {
    sessionStorage.setItem('role', 'user')
    vi.mocked(api.fetchMe).mockResolvedValue({ ...pendingSiti, status: 'approved', permissions: ['Manage Inventory'] })
    fakeInventoryServer([category(1, 'Bakery')], [product(1, 'Croissant', 1, 45000, 3)])
    window.history.pushState({}, '', '/inventory')
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('link', { name: 'Open Bakery category' }))
    expect(await screen.findByText('Croissant')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Back to inventory' }))
    await user.click(screen.getByRole('link', { name: 'Transaction' }))
    await user.click(await screen.findByRole('button', { name: 'New Transaction' }))
    expect(await screen.findByRole('button', { name: 'Add Croissant to order list' })).toBeEnabled()

    expect(api.fetchCategories).toHaveBeenCalledTimes(1)
    expect(api.fetchProducts).toHaveBeenCalledTimes(1)
  })

  it('shows the error and tries again when the inventory cannot be loaded', async () => {
    sessionStorage.setItem('role', 'admin')
    fakeInventoryServer([category(1, 'Bakery')])
    vi.mocked(api.fetchCategories).mockRejectedValueOnce(new ApiError(500, 'Something went wrong. Please try again.'))
    window.history.pushState({}, '', '/inventory')
    const user = userEvent.setup()
    render(<App />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong. Please try again.')
    expect(screen.queryByText('Loading categories')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /add new category \+/i })).toBeDisabled()

    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('link', { name: 'Open Bakery category' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('reads the inventory from the employee routes and forgets it after logging out', async () => {
    fakeInventoryServer([category(1, 'Bakery')], [product(1, 'Croissant', 1, 45000, 0)])
    vi.mocked(api.logoutEmployee).mockResolvedValue(null)
    sessionStorage.setItem('role', 'user')
    window.history.pushState({}, '', '/dashboard')
    const user = userEvent.setup()
    render(<App />)

    expect(await screen.findByText('Croissant')).toBeInTheDocument()
    expect(api.fetchMe).toHaveBeenCalled()

    expect(api.fetchCategories).toHaveBeenCalledTimes(1)

    // Another employee of a store without products logs in on the same tab
    await user.click(screen.getByRole('button', { name: 'Logout' }))
    await screen.findByRole('heading', { name: 'Login', level: 1 })
    fakeInventoryServer()
    vi.mocked(api.loginEmployee).mockResolvedValue({ ...pendingSiti, status: 'approved', role: 'Cashier' })
    await user.type(screen.getByLabelText(/email/i), 'siti@erusea.test')
    await user.type(screen.getByLabelText(/password/i), 'secret123!')
    await user.click(screen.getByRole('button', { name: 'Login' }))

    expect(await screen.findByRole('button', { name: 'Start a new transaction' })).toBeInTheDocument()
    expect(await screen.findByText('No items are out of stock.')).toBeInTheDocument()
    expect(screen.queryByText('Croissant')).not.toBeInTheDocument()
    expect(api.fetchCategories).toHaveBeenCalledTimes(2)
  })

  it('shows an empty product list on the transaction page for a store without products', async () => {
    sessionStorage.setItem('role', 'user')
    window.history.pushState({}, '', '/transactions')
    render(<App />)

    expect(await screen.findByText('the products will be displayed here')).toBeInTheDocument()
    expect(screen.queryAllByRole('button', { name: /to order list$/ })).toHaveLength(0)
  })

  it('shows the store products on the transaction page', async () => {
    sessionStorage.setItem('role', 'user')
    fakeInventoryServer(storeCategories, storeProducts)
    window.history.pushState({}, '', '/transactions')
    const user = userEvent.setup()
    render(<App />)
    const orderList = await screen.findByRole('complementary', { name: 'Order List' })

    expect(await screen.findAllByRole('button', { name: /to order list$/ })).toHaveLength(9)
    expect(screen.getByRole('button', { name: 'Add Indomie Goreng to order list' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Noodles' }))
    expect(screen.getAllByRole('button', { name: /to order list$/ })).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'All' }))

    await user.click(screen.getByRole('button', { name: 'Add Susu ultra 1L to order list' }))
    await user.click(screen.getByRole('button', { name: 'Add Susu ultra 1L to order list' }))
    expect(within(orderList).getByText('x2')).toBeInTheDocument()
    expect(within(orderList).getAllByText('Rp 55.600')).toHaveLength(2)
  })

  it('carries the order from checkout into the payment page and pays with cash', async () => {
    sessionStorage.setItem('role', 'user')
    fakeInventoryServer(storeCategories, storeProducts)
    window.history.pushState({}, '', '/transactions')
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: 'Add Susu ultra 1L to order list' }))
    await user.click(screen.getByRole('button', { name: 'Add Susu ultra 1L to order list' }))
    await user.click(screen.getByRole('button', { name: 'Add Burnt cheesecake 1 slice to order list' }))
    await user.click(screen.getByRole('button', { name: 'Checkout' }))

    // Order summary shows the checked-out items and a random code like "JKW027"
    const codeHeading = await screen.findByRole('heading', { level: 2, name: /^[A-Z]{3}\d{3}$/ })
    expect(window.location.pathname).toBe('/payment')
    const code = codeHeading.textContent ?? ''
    const summary = screen.getByRole('region', { name: code })
    expect(within(summary).getByText('Pending')).toBeInTheDocument()
    expect(within(summary).getByText('2 Items')).toBeInTheDocument()
    expect(within(summary).getByText('Susu ultra 1L')).toBeInTheDocument()
    expect(within(summary).getByText('x2')).toBeInTheDocument()
    expect(within(summary).getByText('Rp 55.600')).toBeInTheDocument()
    // Subtotal Rp 78.100 + PPN 11% (Rp 8.591)
    expect(screen.getAllByText('Rp 86.691')).toHaveLength(2)

    // Cash: quick amounts fill the input and the change updates
    const cashInput = screen.getByLabelText('Cash Received')
    await user.click(screen.getByRole('button', { name: 'Exact Money' }))
    expect(cashInput).toHaveValue('Rp 86.691')
    expect(screen.getByText('Rp 0')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Rp 100.000' }))
    expect(screen.getByText('Rp 13.309')).toBeInTheDocument()

    await user.clear(cashInput)
    await user.type(cashInput, '50000')
    expect(cashInput).toHaveValue('Rp 50.000')
    await user.click(screen.getByRole('button', { name: 'Pay Now' }))
    expect(screen.getByText('Cash received is less than the total bill')).toBeInTheDocument()

    // Going back keeps the order and its code for editing
    await user.click(screen.getByRole('link', { name: 'Back to transaction' }))
    const orderList = screen.getByRole('complementary', { name: 'Order List' })
    expect(within(orderList).getByText('x2')).toBeInTheDocument()
    expect(within(orderList).getByText('Burnt cheesecake 1 slice')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Checkout' }))
    expect(screen.getByRole('heading', { level: 2, name: code })).toBeInTheDocument()

    // A valid payment opens the confirmation with the same transaction
    await user.click(screen.getByRole('button', { name: 'Exact Money' }))
    await user.click(screen.getByRole('button', { name: 'Pay Now' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Transaction Successful' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/confirmation')
    expect(screen.getByText(code)).toBeInTheDocument()
    expect(screen.getByText(/^\d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}$/)).toBeInTheDocument()
    expect(screen.getByText('Cash')).toBeInTheDocument()
    expect(screen.getByText('Success')).toBeInTheDocument()

    const orderDetails = screen.getByRole('table')
    expect(within(orderDetails).getByRole('row', { name: 'Susu ultra 1L x2 Rp 27.800 Rp 55.600' })).toBeInTheDocument()
    expect(within(orderDetails).getByRole('row', { name: 'Burnt cheesecake 1 slice x1 Rp 22.500 Rp 22.500' })).toBeInTheDocument()
    expect(screen.getByText('Rp 78.100')).toBeInTheDocument()
    expect(screen.getByText('Tax (PPN 11%)')).toBeInTheDocument()
    expect(screen.getByText('Rp 8.591')).toBeInTheDocument()
    expect(screen.getByText('Rp 86.691')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Copy transaction number' }))
    expect(await navigator.clipboard.readText()).toBe(code)

    await user.click(screen.getByRole('link', { name: 'Continue to dashboard' }))
    expect(window.location.pathname).toBe('/dashboard')
  })

  it('validates debit card details before confirming the payment', async () => {
    sessionStorage.setItem('role', 'user')
    fakeInventoryServer(storeCategories, storeProducts)
    window.history.pushState({}, '', '/transactions')
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: 'Add Aqua 600Ml to order list' }))
    await user.click(screen.getByRole('button', { name: 'Checkout' }))

    await user.click(screen.getByRole('button', { name: 'Debit' }))
    expect(screen.queryByLabelText('Cash Received')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pay Now' }))
    expect(screen.getByText('Card number must be 16 digits')).toBeInTheDocument()
    expect(screen.getByText('Card holder name is required')).toBeInTheDocument()
    expect(screen.getByText('Enter the valid period as MM/YY')).toBeInTheDocument()
    expect(screen.getByText('CVC / CVV must be 3 digits')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Card Number'), '4111111111111111')
    expect(screen.getByLabelText('Card Number')).toHaveValue('4111 1111 1111 1111')
    await user.type(screen.getByLabelText('Card Holder Name'), 'Budi Santoso')
    await user.type(screen.getByLabelText('Valid Period'), '0120')
    await user.type(screen.getByLabelText('CVC / CVV'), '123')
    await user.click(screen.getByRole('button', { name: 'Pay Now' }))
    expect(screen.getByText('This card has expired')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/payment')

    await user.clear(screen.getByLabelText('Valid Period'))
    await user.type(screen.getByLabelText('Valid Period'), '1299')
    expect(screen.getByLabelText('Valid Period')).toHaveValue('12/99')
    await user.click(screen.getByRole('button', { name: 'Pay Now' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Transaction Successful' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/confirmation')
    expect(screen.getByText('Debit')).toBeInTheDocument()
    // Rp 5.000 + PPN 11% (Rp 550)
    expect(screen.getByText('Rp 5.550')).toBeInTheDocument()
    expect(screen.queryByText(/4111/)).not.toBeInTheDocument()
  })

  it('sends visitors without a completed payment from the confirmation page to the dashboard', async () => {
    sessionStorage.setItem('role', 'admin')
    window.history.pushState({}, '', '/confirmation')
    render(<App />)

    await waitFor(() => expect(window.location.pathname).toBe('/dashboard'))
    expect(await screen.findByText('No items are out of stock.')).toBeInTheDocument()
    await waitFor(() => expect(api.fetchEmployees).toHaveBeenCalled())
  })

  it('sends visitors without an order from the payment page to the transaction page', async () => {
    sessionStorage.setItem('role', 'user')
    window.history.pushState({}, '', '/payment')
    render(<App />)

    await waitFor(() => expect(window.location.pathname).toBe('/transactions'))
    expect(await screen.findByRole('heading', { name: 'Order List' })).toBeInTheDocument()
    await waitForInventory()
  })

  it('builds an order list on the transaction page', async () => {
    sessionStorage.setItem('role', 'user')
    fakeInventoryServer(
      [category(1, 'Bakery'), category(2, 'Dairy')],
      [
        product(1, 'Croissant', 1, 45000, 2),
        product(2, 'Baguette', 1, 27800, 0),
        product(3, 'Susu ultra 1L', 2, 27800, 10),
      ]
    )
    window.history.pushState({}, '', '/transactions')
    const user = userEvent.setup()
    render(<App />)
    await waitForInventory()
    const orderList = await screen.findByRole('complementary', { name: 'Order List' })

    // Out-of-stock products cannot be added
    expect(await screen.findByText('Out of stock')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add Baguette to order list' })).toBeDisabled()
    expect(within(orderList).getByText('No items added yet')).toBeInTheDocument()
    expect(within(orderList).getByRole('button', { name: 'Checkout' })).toBeDisabled()

    // Category filter and search narrow the product grid
    await user.click(screen.getByRole('button', { name: 'Dairy' }))
    expect(screen.getByRole('button', { name: 'Dairy' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('button', { name: 'Add Croissant to order list' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'All' }))
    await user.type(screen.getByRole('textbox', { name: 'Search product' }), 'crois')
    expect(screen.queryByRole('button', { name: 'Add Susu ultra 1L to order list' })).not.toBeInTheDocument()
    await user.clear(screen.getByRole('textbox', { name: 'Search product' }))

    // Adding the same product twice increases its quantity, capped at stock
    await user.click(screen.getByRole('button', { name: 'Add Croissant to order list' }))
    await user.click(screen.getByRole('button', { name: 'Add Croissant to order list' }))
    expect(within(orderList).getByText('x2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add Croissant to order list' })).toBeDisabled()
    expect(within(orderList).getByRole('button', { name: 'Increase Croissant quantity' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Add Susu ultra 1L to order list' }))
    expect(within(orderList).getByText('Rp 117.800')).toBeInTheDocument()

    await user.click(within(orderList).getByRole('button', { name: 'Decrease Croissant quantity' }))
    expect(within(orderList).getAllByText('x1')).toHaveLength(2)
    expect(within(orderList).getByText('Rp 72.800')).toBeInTheDocument()

    // Decreasing below 1 removes the line
    await user.click(within(orderList).getByRole('button', { name: 'Decrease Croissant quantity' }))
    expect(within(orderList).queryByText('Croissant')).not.toBeInTheDocument()
    expect(within(orderList).getAllByText('Rp 27.800')).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: 'Add Croissant to order list' }))
    await user.click(within(orderList).getByRole('button', { name: 'Remove Susu ultra 1L from order list' }))
    expect(within(orderList).queryByText('Susu ultra 1L')).not.toBeInTheDocument()
    expect(within(orderList).getAllByText('Rp 45.000')).toHaveLength(2)

    await user.click(within(orderList).getByRole('button', { name: 'Remove all' }))
    expect(within(orderList).getByText('No items added yet')).toBeInTheDocument()
    expect(within(orderList).getByText('Rp 0')).toBeInTheDocument()
  })

  it('lists employees from the API and counts who is active or inactive', async () => {
    sessionStorage.setItem('role', 'admin')
    vi.mocked(api.fetchEmployees).mockResolvedValue([
      budi,
      { ...budi, id: 8, name: 'Rina Wati', email: 'rina@ambashop.id', role: null, phone_num: null, status: 'Inactive' },
    ])
    window.history.pushState({}, '', '/employee-management')
    render(<App />)

    const budiRow = await screen.findByRole('row', { name: /Budi Santoso/ })
    expect(within(budiRow).getByText('Cashier')).toBeInTheDocument()
    expect(within(budiRow).getByText('Active')).toBeInTheDocument()
    expect(within(budiRow).getByText('+62 812-3456-789')).toBeInTheDocument()
    expect(within(budiRow).getByText('2026-11-30')).toBeInTheDocument()

    const rinaRow = screen.getByRole('row', { name: /Rina Wati/ })
    expect(within(rinaRow).getByText('No role yet')).toBeInTheDocument()
    expect(within(rinaRow).getByText('Inactive')).toBeInTheDocument()
    expect(within(rinaRow).getByText('—')).toBeInTheDocument()

    expect(screen.queryByText('On Leave')).not.toBeInTheDocument()
    expect(screen.getByText('Total Employees').nextElementSibling).toHaveTextContent('2')
    expect(screen.getByText('Active', { selector: 'p' }).nextElementSibling).toHaveTextContent('1')
    expect(screen.getByText('Inactive', { selector: 'p' }).nextElementSibling).toHaveTextContent('1')
  })

  it('shows empty states when the store has no employees or applicants', async () => {
    sessionStorage.setItem('role', 'admin')
    window.history.pushState({}, '', '/employee-management')
    render(<App />)

    expect(await screen.findByText(/No employees yet/)).toBeInTheDocument()
    expect(screen.getByText('No one is waiting for approval.')).toBeInTheDocument()
    expect(screen.getByText('0 waiting')).toBeInTheDocument()
  })

  it('shows an error when the employee list cannot be loaded', async () => {
    sessionStorage.setItem('role', 'admin')
    vi.mocked(api.fetchEmployees).mockRejectedValue(new ApiError(409, 'You need to create your store first.'))
    window.history.pushState({}, '', '/employee-management')
    render(<App />)

    expect(await screen.findByText('You need to create your store first.')).toBeInTheDocument()
  })

  it('lets the admin accept or decline pending applicants', async () => {
    sessionStorage.setItem('role', 'admin')
    vi.mocked(api.fetchApplicants).mockResolvedValue([siti, rina])
    vi.mocked(api.approveApplicant).mockResolvedValue({
      id: 9,
      name: 'Siti Aminah',
      email: 'siti@erusea.test',
      role: null,
      phone_num: null,
      status: 'Inactive',
      joined_at: '2026-12-01T09:00:00.000000Z',
      shifts: [],
      permissions: [],
      attendance: [],
    })
    vi.mocked(api.declineApplicant).mockResolvedValue(null)
    window.history.pushState({}, '', '/employee-management')
    const user = userEvent.setup()
    render(<App />)

    const applicants = await screen.findByRole('list', { name: 'Pending applicants' })
    expect(await within(applicants).findByText('siti@erusea.test')).toBeInTheDocument()
    expect(within(applicants).getByText('rina@erusea.test')).toBeInTheDocument()
    expect(screen.getByText('2 waiting')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Accept Siti Aminah' }))
    expect(api.approveApplicant).toHaveBeenCalledWith(3)
    const sitiRow = await screen.findByRole('row', { name: /Siti Aminah/ })
    expect(within(sitiRow).getByText('No role yet')).toBeInTheDocument()
    expect(within(applicants).queryByText('siti@erusea.test')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Decline Rina Wati' }))
    expect(api.declineApplicant).toHaveBeenCalledWith(4)
    expect(await screen.findByText('No one is waiting for approval.')).toBeInTheDocument()
    expect(screen.queryByRole('row', { name: /Rina Wati/ })).not.toBeInTheDocument()
  })

  it('keeps saved shifts after the page reloads', async () => {
    sessionStorage.setItem('role', 'admin')
    vi.mocked(api.fetchEmployees).mockResolvedValue([budi])
    window.history.pushState({}, '', '/employee-management')
    const user = userEvent.setup()
    const { unmount } = render(<App />)

    await user.click(await screen.findByRole('button', { name: 'Manage Budi Santoso' }))
    expect(screen.getByLabelText('Monday start time')).toHaveValue('08:00')
    unmount()

    // A reload asks the API again, so the saved schedule comes back
    render(<App />)
    await user.click(await screen.findByRole('button', { name: 'Manage Budi Santoso' }))
    expect(screen.getByLabelText('Monday start time')).toHaveValue('08:00')
    expect(api.fetchEmployees).toHaveBeenCalledTimes(2)
  })

  it('shows a shift error from the API inside the overlay', async () => {
    sessionStorage.setItem('role', 'admin')
    vi.mocked(api.fetchEmployees).mockResolvedValue([budi])
    vi.mocked(api.updateEmployee).mockRejectedValue(
      new ApiError(422, 'End time must be after start time', { 'shifts.0.end_time': 'End time must be after start time' })
    )
    window.history.pushState({}, '', '/employee-management')
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: 'Manage Budi Santoso' }))
    const dialog = screen.getByRole('dialog', { name: 'Manage Employee' })
    await user.click(within(dialog).getByRole('button', { name: 'Save all changes' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('End time must be after start time')
  })

  it('keeps an applicant listed and shows the error when accepting fails', async () => {
    sessionStorage.setItem('role', 'admin')
    vi.mocked(api.fetchApplicants).mockResolvedValue([siti])
    vi.mocked(api.approveApplicant).mockRejectedValue(
      new ApiError(404, 'No applicant with this ID is waiting for approval in your store.')
    )
    window.history.pushState({}, '', '/employee-management')
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: 'Accept Siti Aminah' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No applicant with this ID is waiting for approval in your store.')
    expect(screen.getByRole('button', { name: 'Accept Siti Aminah' })).toBeEnabled()
  })

  it('saves an employee role and phone number from the Manage Employee overlay', async () => {
    sessionStorage.setItem('role', 'admin')
    vi.mocked(api.fetchEmployees).mockResolvedValue([budi])
    vi.mocked(api.updateEmployee).mockResolvedValue({ ...budi, role: 'Manager', phone_num: '0812 3456 7890' })
    window.history.pushState({}, '', '/employee-management')
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: 'Manage Budi Santoso' }))
    const dialog = screen.getByRole('dialog', { name: 'Manage Employee' })
    expect(within(dialog).getByText('budi@ambashop.id')).toBeInTheDocument()
    expect(within(dialog).getByText('Active')).toBeInTheDocument()

    // Saved shifts load into the Shift tab; days without one are days off
    expect(within(dialog).getByLabelText('Monday start time')).toHaveValue('08:00')
    expect(within(dialog).getByLabelText('Monday end time')).toHaveValue('16:00')
    expect(within(dialog).getByLabelText('Monday off')).not.toBeChecked()
    expect(within(dialog).getByLabelText('Tuesday off')).toBeChecked()
    await user.click(within(dialog).getByLabelText('Tuesday off'))
    await user.type(within(dialog).getByLabelText('Tuesday start time'), '1300')
    await user.type(within(dialog).getByLabelText('Tuesday end time'), '2100')

    // Saved attendance loads into the Attendance tab
    await user.click(within(dialog).getByRole('tab', { name: 'Attendance' }))
    const summary = within(dialog).getByRole('list', { name: 'Attendance summary' })
    expect(summary).toHaveTextContent('0Present')
    expect(summary).toHaveTextContent('1Late')
    expect(summary).toHaveTextContent('1Absent')
    expect(within(dialog).getByRole('row', { name: '2026-12-01 08:10 Not recorded Late' })).toBeInTheDocument()

    await user.click(within(dialog).getByRole('tab', { name: 'Role' }))
    expect(within(dialog).getByRole('button', { name: 'Cashier' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(dialog).getByRole('button', { name: 'Manage Transaction' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(dialog).getByRole('button', { name: 'Manage Inventory' }))
    const phone = within(dialog).getByLabelText('Phone Number')
    expect(phone).toHaveValue('+62 812-3456-789')

    // The phone number is checked before saving
    await user.clear(phone)
    await user.type(phone, '0812-ABC')
    await user.click(within(dialog).getByRole('button', { name: 'Save all changes' }))
    expect(phone).toBeInvalid()
    expect(phone).toHaveAccessibleDescription('Phone number may only contain digits, spaces and dashes, with an optional + at the start')
    expect(api.updateEmployee).not.toHaveBeenCalled()

    await user.clear(phone)
    await user.type(phone, ' 0812 3456 7890 ')
    await user.click(within(dialog).getByRole('button', { name: 'Manager' }))
    await user.click(within(dialog).getByRole('button', { name: 'Save all changes' }))

    expect(api.updateEmployee).toHaveBeenCalledWith(7, {
      role: 'Manager',
      phone_num: '0812 3456 7890',
      shifts: [
        { day: 'Monday', start_time: '08:00', end_time: '16:00' },
        { day: 'Tuesday', start_time: '13:00', end_time: '21:00' },
      ],
      permissions: ['Manage Transaction', 'Manage Inventory'],
    })
    await screen.findByRole('row', { name: /Manager/ })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const row = screen.getByRole('row', { name: /Budi Santoso/ })
    expect(within(row).getByText('Manager')).toBeInTheDocument()
    expect(within(row).getByText('0812 3456 7890')).toBeInTheDocument()
  })

  it('clears a phone number and keeps the overlay open on an API error', async () => {
    sessionStorage.setItem('role', 'admin')
    vi.mocked(api.fetchEmployees).mockResolvedValue([{ ...budi, role: null }])
    vi.mocked(api.updateEmployee)
      .mockRejectedValueOnce(new ApiError(500, 'Something went wrong. Please try again.'))
      .mockResolvedValueOnce({ ...budi, role: null, phone_num: null })
    window.history.pushState({}, '', '/employee-management')
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: 'Manage Budi Santoso' }))
    const dialog = screen.getByRole('dialog', { name: 'Manage Employee' })
    expect(within(dialog).getByText('No role yet')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('tab', { name: 'Role' }))
    await user.clear(within(dialog).getByLabelText('Phone Number'))

    await user.click(within(dialog).getByRole('button', { name: 'Save all changes' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Something went wrong. Please try again.')
    expect(api.updateEmployee).toHaveBeenLastCalledWith(7, {
      phone_num: null,
      shifts: [{ day: 'Monday', start_time: '08:00', end_time: '16:00' }],
      permissions: ['Manage Transaction'],
    })

    await user.click(within(dialog).getByRole('button', { name: 'Save all changes' }))
    await screen.findByText('—')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  /** Open the Inventory page of a store with one Bakery category holding a Croissant. */
  const openBakeryInventory = async () => {
    sessionStorage.setItem('role', 'admin')
    fakeInventoryServer([category(1, 'Bakery')], [product(1, 'Croissant', 1, 45000, 3)])
    window.history.pushState({}, '', '/inventory')
    const user = userEvent.setup()
    render(<App />)
    await screen.findByRole('link', { name: 'Open Bakery category' })
    return user
  }

  it('uploads a chosen category image and shows the 2 MB hint', async () => {
    const user = await openBakeryInventory()
    await user.click(screen.getByRole('button', { name: /add new category \+/i }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('JPG, PNG or WebP, max 2 MB')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Category image file')).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp')

    const image = new File(['bread'], 'bread.png', { type: 'image/png' })
    await user.upload(within(dialog).getByLabelText('Category image file'), image)
    expect(within(dialog).getByText('bread.png')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText(/name/i), 'Dairy')
    await user.type(within(dialog).getByLabelText(/unit/i), 'bottle')
    await user.click(within(dialog).getByRole('button', { name: 'Add Category' }))

    await screen.findByRole('link', { name: 'Open Dairy category' })
    // jsdom can't shrink images, so the original file is sent
    expect(api.createCategory).toHaveBeenCalledWith(expect.objectContaining({ category_name: 'Dairy', image }))
  })

  it('rejects an image over 2 MB as soon as it is picked and keeps the previous one', async () => {
    const user = await openBakeryInventory()
    await user.click(screen.getByRole('button', { name: /add new category \+/i }))
    const dialog = screen.getByRole('dialog')
    const fileInput = within(dialog).getByLabelText('Category image file')

    const small = new File(['bread'], 'bread.jpg', { type: 'image/jpeg' })
    await user.upload(fileInput, small)
    await user.upload(fileInput, new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'huge.jpg', { type: 'image/jpeg' }))

    expect(within(dialog).getByText('Image must be 2 MB or smaller')).toBeInTheDocument()
    expect(within(dialog).getByText('bread.jpg')).toBeInTheDocument()
    expect(within(dialog).queryByText('huge.jpg')).not.toBeInTheDocument()

    await user.type(within(dialog).getByLabelText(/name/i), 'Dairy')
    await user.type(within(dialog).getByLabelText(/unit/i), 'bottle')
    await user.click(within(dialog).getByRole('button', { name: 'Add Category' }))
    await screen.findByRole('link', { name: 'Open Dairy category' })
    expect(api.createCategory).toHaveBeenCalledWith(expect.objectContaining({ image: small }))
  })

  it('says "Keeping the current image" when editing a category that has one', async () => {
    sessionStorage.setItem('role', 'admin')
    fakeInventoryServer([{ ...category(1, 'Bakery'), img_url: 'https://ik.imagekit.io/erusea/Erusea/Categories/a.webp' }])
    window.history.pushState({}, '', '/inventory')
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: 'Edit Bakery category' }))
    expect(within(screen.getByRole('dialog')).getByText('Keeping the current image')).toBeInTheDocument()
  })

  it('shows "Saving…" while a category saves and the API message under its field', async () => {
    let rejectSave: (error: ApiError) => void = () => {}
    const user = await openBakeryInventory()
    vi.mocked(api.createCategory).mockImplementationOnce(
      () => new Promise((_, reject) => { rejectSave = reject })
    )
    await user.click(screen.getByRole('button', { name: /add new category \+/i }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText(/name/i), 'Dairy')
    await user.type(within(dialog).getByLabelText(/unit/i), 'bottle')
    await user.click(within(dialog).getByRole('button', { name: 'Add Category' }))

    expect(within(dialog).getByRole('button', { name: 'Saving…' })).toBeDisabled()

    rejectSave(new ApiError(422, 'Category already exists', { category_name: 'Category already exists' }))
    expect(await within(dialog).findByText('Category already exists')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Add Category' })).toBeEnabled()
    expect(within(dialog).getByLabelText(/name/i)).toHaveValue('Dairy')
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows an upload error from the API above the buttons and keeps the overlay open', async () => {
    const user = await openBakeryInventory()
    vi.mocked(api.createCategory).mockRejectedValueOnce(
      new ApiError(503, "Image uploads aren't set up yet. Add the ImageKit private key to backend/.env.")
    )
    await user.click(screen.getByRole('button', { name: /add new category \+/i }))
    const dialog = screen.getByRole('dialog')
    await user.upload(within(dialog).getByLabelText('Category image file'), new File(['x'], 'a.webp', { type: 'image/webp' }))
    await user.type(within(dialog).getByLabelText(/name/i), 'Dairy')
    await user.type(within(dialog).getByLabelText(/unit/i), 'bottle')
    await user.click(within(dialog).getByRole('button', { name: 'Add Category' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      "Image uploads aren't set up yet. Add the ImageKit private key to backend/.env."
    )
    expect(screen.queryByRole('link', { name: 'Open Dairy category' })).not.toBeInTheDocument()
  })

  it('shows product errors from the API under price and stock', async () => {
    const user = await openBakeryInventory()
    vi.mocked(api.createProduct).mockRejectedValueOnce(
      new ApiError(422, 'Please enter a valid price', {
        price: 'Please enter a valid price',
        stock: 'Stock must be a whole number of 0 or more',
      })
    )
    await user.click(screen.getByRole('link', { name: 'Open Bakery category' }))
    await user.click(screen.getByRole('button', { name: 'Add new product' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('JPG, PNG or WebP, max 2 MB')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText(/name/i), 'Baguette')
    await user.type(within(dialog).getByLabelText(/price/i), '99999999999999')
    await user.type(within(dialog).getByLabelText(/unit/i), 'piece')
    await user.click(within(dialog).getByRole('button', { name: 'Add Product' }))

    expect(await within(dialog).findByText('Please enter a valid price')).toBeInTheDocument()
    expect(within(dialog).getByText('Stock must be a whole number of 0 or more')).toBeInTheDocument()
    expect(within(dialog).getByRole('heading', { name: 'Add Product' })).toBeInTheDocument()
  })

  it('keeps the delete confirmation open with the error when deleting fails, then deletes', async () => {
    const user = await openBakeryInventory()
    vi.mocked(api.deleteCategory).mockRejectedValueOnce(new ApiError(null, "Couldn't reach the server. Check your connection and try again."))
    await user.click(screen.getByRole('button', { name: 'Edit Bakery category' }))
    await user.click(screen.getByRole('button', { name: 'Delete Category' }))
    const confirm = screen.getByRole('alertdialog', { name: 'Delete category?' })
    expect(confirm).toHaveTextContent('Its 1 product will be deleted too.')

    await user.click(within(confirm).getByRole('button', { name: 'Delete' }))
    expect(await within(confirm).findByRole('alert')).toHaveTextContent("Couldn't reach the server.")
    expect(screen.getByRole('link', { name: 'Open Bakery category' })).toBeInTheDocument()

    await user.click(within(confirm).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Open Bakery category' })).not.toBeInTheDocument()
    expect(api.deleteCategory).toHaveBeenCalledWith(1)
  })

  it('deletes a product after confirming', async () => {
    const user = await openBakeryInventory()
    await user.click(screen.getByRole('link', { name: 'Open Bakery category' }))
    await user.click(screen.getByRole('button', { name: 'Edit Croissant' }))
    await user.click(screen.getByRole('button', { name: 'Delete Product' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('the products will be displayed here')).toBeInTheDocument()
    expect(api.deleteProduct).toHaveBeenCalledWith(1)
  })

  it('hides the add and edit buttons from an employee without Manage Inventory', async () => {
    fakeInventoryServer([category(1, 'Bakery')], [product(1, 'Croissant', 1, 45000, 3)])
    vi.mocked(api.fetchMe).mockResolvedValue({ ...pendingSiti, status: 'approved', permissions: ['Manage Transaction'] })
    sessionStorage.setItem('role', 'user')
    window.history.pushState({}, '', '/inventory')
    const user = userEvent.setup()
    render(<App />)

    const bakery = await screen.findByRole('link', { name: 'Open Bakery category' })
    expect(screen.queryByRole('button', { name: /add new category \+/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit Bakery category' })).not.toBeInTheDocument()

    await user.click(bakery)
    expect(screen.getByText('Croissant')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add new product' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit Croissant' })).not.toBeInTheDocument()
  })

  it('tells an employee without Manage Inventory when the store has no categories', async () => {
    sessionStorage.setItem('role', 'user')
    window.history.pushState({}, '', '/inventory')
    render(<App />)

    expect(await screen.findByText('No categories yet.')).toBeInTheDocument()
  })

  it('shows the add and edit buttons to an employee with Manage Inventory', async () => {
    fakeInventoryServer([category(1, 'Bakery')], [product(1, 'Croissant', 1, 45000, 3)])
    vi.mocked(api.fetchMe).mockResolvedValue({ ...pendingSiti, status: 'approved', permissions: ['Manage Inventory'] })
    sessionStorage.setItem('role', 'user')
    window.history.pushState({}, '', '/inventory')
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: 'Edit Bakery category' }))
    expect(screen.getByRole('heading', { name: 'Edit Category' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close add category overlay' }))
    expect(screen.getByRole('button', { name: /add new category \+/i })).toBeEnabled()

    await user.click(screen.getByRole('link', { name: 'Open Bakery category' }))
    expect(screen.getByRole('button', { name: 'Add new product' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit Croissant' })).toBeInTheDocument()
  })

  it('shows sized ImageKit images on the inventory pages', async () => {
    sessionStorage.setItem('role', 'user')
    vi.mocked(api.fetchMe).mockResolvedValue({ ...pendingSiti, status: 'approved', permissions: ['Manage Inventory'] })
    const categoryImage = 'https://ik.imagekit.io/erusea/Erusea/Categories/store-1-bakery.webp'
    const productImage = 'https://ik.imagekit.io/erusea/Erusea/Products/store-1-croissant.webp'
    fakeInventoryServer(
      [{ ...category(1, 'Bakery'), img_url: categoryImage }],
      [{ ...product(1, 'Croissant', 1, 45000, 3), img_url: productImage }]
    )
    window.history.pushState({}, '', '/inventory')
    const user = userEvent.setup()
    render(<App />)

    const bakery = await screen.findByRole('link', { name: 'Open Bakery category' })
    // The thumbnail is decorative (alt=""), because the name is shown next to it
    expect(bakery.querySelector('img')).toHaveAttribute('src', `${categoryImage}?tr=w-56,h-56,q-80`)

    await user.click(bakery)
    expect(await screen.findByRole('img', { name: 'Croissant' })).toHaveAttribute('src', `${productImage}?tr=w-174,h-120,q-80,c-at_max`)

    await user.click(screen.getByRole('link', { name: 'Back to inventory' }))
    await user.click(screen.getByRole('link', { name: 'Dashboard' }))
    await waitFor(() =>
      expect(screen.getByText('Croissant').closest('div')?.parentElement?.querySelector('img')).toHaveAttribute(
        'src',
        `${productImage}?tr=w-40,h-40,q-80`
      )
    )

    await user.click(screen.getByRole('link', { name: 'Transaction' }))
    await user.click(await screen.findByRole('button', { name: 'New Transaction' }))
    expect(await screen.findByRole('img', { name: 'Croissant' })).toHaveAttribute('src', `${productImage}?tr=w-200,h-132,q-80,c-at_max`)
  })

  it('redirects admins from /transactions and /payment to /transaction-history', async () => {
    sessionStorage.setItem('role', 'admin')
    window.history.pushState({}, '', '/transactions')
    const { unmount } = render(<App />)

    expect(await screen.findByRole('heading', { name: 'Transaction History' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/transaction-history')
    unmount()

    window.history.pushState({}, '', '/payment')
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Transaction History' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/transaction-history')
  })

  it('handles 422/409 errors on Pay Now and lowers product stock after a completed sale', async () => {
    sessionStorage.setItem('role', 'user')
    fakeInventoryServer([category(1, 'Bakery')], [product(1, 'Croissant', 1, 45000, 3)])
    window.history.pushState({}, '', '/transactions')
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: 'Add Croissant to order list' }))
    await user.click(screen.getByRole('button', { name: 'Checkout' }))

    const originalCode = (await screen.findByRole('heading', { level: 2, name: /^[A-Z]{3}\d{3}$/ })).textContent ?? ''
    await user.click(screen.getByRole('button', { name: 'Exact Money' }))

    // 422 stock error
    vi.mocked(api.createTransaction).mockRejectedValueOnce(
      new ApiError(422, 'Validation failed', { 'items.0.quantity': 'Only 3 left of Croissant' })
    )
    await user.click(screen.getByRole('button', { name: 'Pay Now' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Only 3 left of Croissant')

    // 409 code_taken regenerates order code
    vi.mocked(api.createTransaction).mockRejectedValueOnce(
      new ApiError(409, 'This order code is already used.', {}, { code_taken: true })
    )
    await user.click(screen.getByRole('button', { name: 'Pay Now' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/This order code was already used, so it changed to [A-Z]{3}\d{3}\. Press Pay Now again\./)
    const nextCode = screen.getByRole('heading', { level: 2, name: /^[A-Z]{3}\d{3}$/ }).textContent ?? ''
    expect(nextCode).not.toBe('')
    if (nextCode === originalCode) {
      // Even in the 1/17,576,000 collision case, the alert still shows the code
      expect(alert).toHaveTextContent(nextCode)
    }

    // 409 prices changed
    vi.mocked(api.createTransaction).mockRejectedValueOnce(
      new ApiError(409, 'Prices have changed', {}, { total: 55000 })
    )
    await user.click(screen.getByRole('button', { name: 'Pay Now' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Prices have changed. Go back to review the order.')

    // Successful Pay Now -> Confirmation -> /transactions shows lowered stock (3 - 1 = 2)
    await user.click(screen.getByRole('button', { name: 'Pay Now' }))
    expect(await screen.findByRole('heading', { name: 'Transaction Successful' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Continue to dashboard' }))
    await user.click(await screen.findByRole('button', { name: 'Start a new transaction' }))
    expect(await screen.findByText('2 in stock')).toBeInTheDocument()
  })
})