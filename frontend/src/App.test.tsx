import { render, screen, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import App from './App'
import * as api from './lib/api'
import { ApiError, type ApiApplicant, type ApiEmployee, type ApiStore, type ApiUser } from './lib/api'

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
  }
})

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
    localStorage.clear()
    window.history.pushState({}, '', '/')
    vi.resetAllMocks()
    vi.mocked(api.fetchEmployees).mockResolvedValue([])
    vi.mocked(api.fetchApplicants).mockResolvedValue([])
  })

  it('opens the transaction page from the employee dashboard', async () => {
    localStorage.setItem('role', 'user')
    window.history.pushState({}, '', '/dashboard')
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Start a new transaction' }))
    expect(window.location.pathname).toBe('/transactions')
    expect(screen.getByRole('heading', { name: 'Order List' })).toBeInTheDocument()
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
    expect(localStorage.getItem('role')).toBe('admin')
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
    expect(localStorage.getItem('role')).toBeNull()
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
    expect(localStorage.getItem('role')).toBeNull()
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
    expect(localStorage.getItem('role')).toBe('admin')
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
    expect(localStorage.getItem('role')).toBeNull()
  })

  it('sends an approved employee to their dashboard after logging in', async () => {
    vi.mocked(api.loginEmployee).mockResolvedValue({ ...pendingSiti, status: 'approved', role: 'Cashier' })
    const user = userEvent.setup()
    await openLoginForm(user, 'user')

    await user.type(screen.getByLabelText(/email/i), 'siti@erusea.test')
    await user.type(screen.getByLabelText(/password/i), 'secret123!')
    await user.click(screen.getByRole('button', { name: 'Login' }))

    expect(await screen.findByRole('button', { name: 'Start a new transaction' })).toBeInTheDocument()
    expect(localStorage.getItem('role')).toBe('user')
    expect(api.fetchEmployees).not.toHaveBeenCalled()
  })

  it('opens the inventory page from the admin dashboard', async () => {
    localStorage.setItem('role', 'admin')
    window.history.pushState({}, '', '/dashboard')
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Manage Inventory' }))
    expect(window.location.pathname).toBe('/inventory')
    expect(screen.getByRole('heading', { name: 'Add or manage inventory' })).toBeInTheDocument()
  })

  it('logs an admin out from the navbar and opens the admin login form', async () => {
    vi.mocked(api.logoutAdmin).mockResolvedValue(null)
    localStorage.setItem('role', 'admin')
    window.history.pushState({}, '', '/dashboard')
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Logout' }))

    expect(await screen.findByRole('heading', { name: 'Login', level: 1 })).toBeInTheDocument()
    expect(api.logoutAdmin).toHaveBeenCalledOnce()
    expect(api.logoutEmployee).not.toHaveBeenCalled()
    expect(window.location.pathname).toBe('/login')
    expect(window.location.search).toBe('?type=admin&mode=login')
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument()
    expect(localStorage.getItem('role')).toBeNull()
  })

  it('logs an employee out from the navbar and opens the employee login form', async () => {
    vi.mocked(api.logoutEmployee).mockResolvedValue(null)
    localStorage.setItem('role', 'user')
    window.history.pushState({}, '', '/dashboard')
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Logout' }))

    expect(await screen.findByRole('heading', { name: 'Login', level: 1 })).toBeInTheDocument()
    expect(api.logoutEmployee).toHaveBeenCalledOnce()
    expect(api.logoutAdmin).not.toHaveBeenCalled()
    expect(window.location.search).toBe('?type=user&mode=login')
    expect(localStorage.getItem('role')).toBeNull()
  })

  it('counts an already ended session as logged out', async () => {
    vi.mocked(api.logoutAdmin).mockRejectedValue(new ApiError(401, 'You need to log in as an admin first.'))
    localStorage.setItem('role', 'admin')
    window.history.pushState({}, '', '/inventory')
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Logout' }))

    expect(await screen.findByRole('heading', { name: 'Login', level: 1 })).toBeInTheDocument()
    expect(localStorage.getItem('role')).toBeNull()
  })

  it('stays logged in and shows an error when logging out fails', async () => {
    vi.mocked(api.logoutAdmin).mockRejectedValue(
      new ApiError(null, "Couldn't reach the server. Check your connection and try again.")
    )
    localStorage.setItem('role', 'admin')
    window.history.pushState({}, '', '/dashboard')
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Logout' }))

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't log out. Please try again.")
    expect(window.location.pathname).toBe('/dashboard')
    expect(localStorage.getItem('role')).toBe('admin')
    expect(screen.getByRole('button', { name: 'Logout' })).toBeEnabled()
  })

  it('shows empty states on a new admin dashboard and lists active employees', async () => {
    vi.mocked(api.fetchEmployees).mockResolvedValue([
      budi,
      { ...budi, id: 8, name: 'Rina Wati', email: 'rina@ambashop.id', status: 'Inactive' },
    ])
    window.history.pushState({}, '', '/dashboard')
    render(<App />)

    expect(screen.getByText('Rp 0')).toBeInTheDocument()
    expect(screen.getByText('No items are out of stock.')).toBeInTheDocument()
    expect(screen.getByText('No items are running low.')).toBeInTheDocument()
    expect(screen.queryByText(/please restock/i)).not.toBeInTheDocument()
    expect(screen.getByText('No transactions yet. Completed sales will appear here.')).toBeInTheDocument()

    expect(await screen.findByText('Budi Santoso')).toBeInTheDocument()
    expect(screen.getByText('1 active')).toBeInTheDocument()
    expect(screen.queryByText('Rina Wati')).not.toBeInTheDocument()
  })

  it('renders an accessible dashboard with working navigation when visiting /dashboard', async () => {
    window.history.pushState({}, '', '/dashboard')
    const user = userEvent.setup()
    render(<App />)

    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument()
    expect(screen.getByText('manage transactions and view history')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: "Today's Sale" })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')

    await user.click(screen.getByRole('link', { name: 'Transaction' }))
    expect(screen.getByRole('heading', { name: 'Order List' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Search product' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Back to dashboard' }))
    await user.click(screen.getByRole('link', { name: 'Inventory' }))
    expect(screen.getByRole('heading', { name: 'Add or manage inventory' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Inventory' })).toHaveAttribute('aria-current', 'page')

    await user.click(screen.getByRole('button', { name: /add new category \+/i }))
    await user.type(screen.getByLabelText(/name/i), 'Bakery')
    await user.type(screen.getByLabelText(/unit/i), 'piece')
    await user.click(screen.getByRole('button', { name: 'Add Category' }))

    await user.click(screen.getByRole('link', { name: 'Open Bakery category' }))
    expect(screen.getByRole('heading', { name: 'Bakery', level: 1 })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument()
  })

  it('adds a new category from Inventory and a new product from Category', async () => {
    window.history.pushState({}, '', '/inventory')
    const user = userEvent.setup()
    render(<App />)

    // Add a new category
    await user.click(screen.getByRole('button', { name: /add new category \+/i }))
    expect(screen.getByRole('heading', { name: 'Add Category', level: 1 })).toBeInTheDocument()

    await user.type(screen.getByLabelText(/name/i), 'Beverages')
    await user.type(screen.getByLabelText(/unit/i), 'bottle')
    await user.click(screen.getByRole('button', { name: 'Add Category' }))

    // Inventory page updates with the new category
    expect(screen.getByRole('link', { name: 'Open Beverages category' })).toBeInTheDocument()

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

    // Category page updates with the new product
    expect(screen.getByText('Matcha Latte')).toBeInTheDocument()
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

    expect(screen.getByRole('link', { name: 'Open Drinks category' })).toBeInTheDocument()

    // Open Drinks category and edit Matcha Latte
    await user.click(screen.getByRole('link', { name: 'Open Drinks category' }))
    await user.click(screen.getByRole('button', { name: 'Edit Matcha Latte' }))
    expect(screen.getByRole('heading', { name: 'Edit Product', level: 1 })).toBeInTheDocument()
    const productNameInput = screen.getByLabelText(/name/i)
    expect(productNameInput).toHaveValue('Matcha Latte')
    await user.clear(productNameInput)
    await user.type(productNameInput, 'Iced Matcha')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    expect(screen.getByText('Iced Matcha')).toBeInTheDocument()
    expect(screen.queryByText('Matcha Latte')).not.toBeInTheDocument()

    // The dashboard warns about the product's low stock
    await user.click(screen.getByRole('link', { name: 'Back to inventory' }))
    await user.click(screen.getByRole('link', { name: 'Dashboard' }))
    expect(screen.getByText('Some items are running low, please restock soon.')).toBeInTheDocument()
    expect(screen.getByText('Iced Matcha')).toBeInTheDocument()
    expect(screen.getByText('2 left')).toBeInTheDocument()
    expect(screen.getByText('No items are out of stock.')).toBeInTheDocument()
  })

  it('shows dummy products on the transaction page while the inventory is empty', async () => {
    window.history.pushState({}, '', '/transactions')
    const user = userEvent.setup()
    render(<App />)
    const orderList = screen.getByRole('complementary', { name: 'Order List' })

    expect(screen.getAllByRole('button', { name: /to order list$/ })).toHaveLength(19)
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
    window.history.pushState({}, '', '/transactions')
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Add Susu ultra 1L to order list' }))
    await user.click(screen.getByRole('button', { name: 'Add Susu ultra 1L to order list' }))
    await user.click(screen.getByRole('button', { name: 'Add Burnt cheesecake 1 slice to order list' }))
    await user.click(screen.getByRole('button', { name: 'Checkout' }))

    // Order summary shows the checked-out items and a random code like "JKW027"
    expect(window.location.pathname).toBe('/payment')
    const code = screen.getByRole('heading', { level: 2, name: /^[A-Z]{3}\d{3}$/ }).textContent ?? ''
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
    expect(window.location.pathname).toBe('/confirmation')
    expect(screen.getByRole('heading', { level: 1, name: 'Transaction Successful' })).toBeInTheDocument()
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
    window.history.pushState({}, '', '/transactions')
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Add Aqua 600Ml to order list' }))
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

    expect(window.location.pathname).toBe('/confirmation')
    expect(screen.getByText('Debit')).toBeInTheDocument()
    // Rp 5.000 + PPN 11% (Rp 550)
    expect(screen.getByText('Rp 5.550')).toBeInTheDocument()
    expect(screen.queryByText(/4111/)).not.toBeInTheDocument()
  })

  it('sends visitors without a completed payment from the confirmation page to the dashboard', () => {
    window.history.pushState({}, '', '/confirmation')
    render(<App />)

    expect(window.location.pathname).toBe('/dashboard')
  })

  it('sends visitors without an order from the payment page to the transaction page', () => {
    window.history.pushState({}, '', '/payment')
    render(<App />)

    expect(window.location.pathname).toBe('/transactions')
    expect(screen.getByRole('heading', { name: 'Order List' })).toBeInTheDocument()
  })

  it('builds an order list on the transaction page', async () => {
    window.history.pushState({}, '', '/inventory')
    const user = userEvent.setup()
    render(<App />)

    const addProduct = async (name: string, price: string, stock: number) => {
      await user.click(screen.getByRole('button', { name: 'Add new product' }))
      await user.type(screen.getByLabelText(/name/i), name)
      await user.type(screen.getByLabelText(/price/i), price)
      await user.type(screen.getByLabelText(/unit/i), 'piece')
      for (let i = 0; i < stock; i++) {
        await user.click(screen.getByRole('button', { name: 'Increase stock' }))
      }
      await user.click(screen.getByRole('button', { name: 'Add Product' }))
    }

    for (const category of ['Bakery', 'Dairy']) {
      await user.click(screen.getByRole('button', { name: /add new category \+/i }))
      await user.type(screen.getByLabelText(/name/i), category)
      await user.type(screen.getByLabelText(/unit/i), 'piece')
      await user.click(screen.getByRole('button', { name: 'Add Category' }))
    }

    await user.click(screen.getByRole('link', { name: 'Open Bakery category' }))
    await addProduct('Croissant', '45000', 2)
    await addProduct('Baguette', '27800', 0)
    await user.click(screen.getByRole('link', { name: 'Back to inventory' }))
    await user.click(screen.getByRole('link', { name: 'Open Dairy category' }))
    await addProduct('Susu ultra 1L', '27800', 10)
    await user.click(screen.getByRole('link', { name: 'Back to inventory' }))

    await user.click(screen.getByRole('link', { name: 'Transaction' }))
    const orderList = screen.getByRole('complementary', { name: 'Order List' })

    // Out-of-stock products cannot be added
    expect(screen.getByText('Out of stock')).toBeInTheDocument()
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
    window.history.pushState({}, '', '/employee-management')
    render(<App />)

    expect(await screen.findByText(/No employees yet/)).toBeInTheDocument()
    expect(screen.getByText('No one is waiting for approval.')).toBeInTheDocument()
    expect(screen.getByText('0 waiting')).toBeInTheDocument()
  })

  it('shows an error when the employee list cannot be loaded', async () => {
    vi.mocked(api.fetchEmployees).mockRejectedValue(new ApiError(409, 'You need to create your store first.'))
    window.history.pushState({}, '', '/employee-management')
    render(<App />)

    expect(await screen.findByText('You need to create your store first.')).toBeInTheDocument()
  })

  it('lets the admin accept or decline pending applicants', async () => {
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
    expect(within(applicants).getByText('siti@erusea.test')).toBeInTheDocument()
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
    await user.click(within(dialog).getByRole('button', { name: 'View Finance' }))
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
      permissions: ['Manage Transaction', 'View Finance'],
    })
    await screen.findByRole('row', { name: /Manager/ })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const row = screen.getByRole('row', { name: /Budi Santoso/ })
    expect(within(row).getByText('Manager')).toBeInTheDocument()
    expect(within(row).getByText('0812 3456 7890')).toBeInTheDocument()
  })

  it('clears a phone number and keeps the overlay open on an API error', async () => {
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
})