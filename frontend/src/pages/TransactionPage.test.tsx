import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../App'
import * as api from '../lib/api'
import { ApiError, type ApiTransaction, type ApiTransactionPage } from '../lib/api'

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>()
  return {
    ...actual,
    fetchCategories: vi.fn(),
    fetchProducts: vi.fn(),
    fetchEmployees: vi.fn(),
    fetchApplicants: vi.fn(),
    fetchAdminMe: vi.fn(),
    fetchMe: vi.fn(),
    fetchTransactionSummary: vi.fn(),
    fetchTransactions: vi.fn(),
    fetchTransaction: vi.fn(),
  }
})

const store = {
  id: 1,
  store_name: 'Toko Erusea',
  store_code: 'erusea-123',
  store_category: 'Grocery',
  currency: 'IDR',
}

const sampleTransactions: ApiTransaction[] = [
  {
    code: 'JKW023',
    transaction_date: '2026-12-10T07:10:00Z',
    payment_method: 'cash',
    cashier_name: 'Supardi',
    subtotal: 180180,
    tax: 19820,
    total: 200000,
    items: [
      {
        name: 'Croissant butter filling frozen',
        unit: 'pcs',
        unit_price: 45000,
        quantity: 2,
        subtotal: 90000,
        img_url: null,
      },
      {
        name: 'Susu ultra 1L',
        unit: 'carton',
        unit_price: 27800,
        quantity: 1,
        subtotal: 27800,
        img_url: null,
      },
    ],
  },
  {
    code: 'NGW002',
    transaction_date: '2026-12-10T06:00:00Z',
    payment_method: 'debit',
    cashier_name: 'Budi Santoso',
    subtotal: 162162,
    tax: 17838,
    total: 180000,
  },
]

const makePage = (
  data: ApiTransaction[],
  overrides: Partial<ApiTransactionPage['meta']> = {}
): ApiTransactionPage => ({
  data,
  meta: {
    current_page: 1,
    last_page: 1,
    per_page: 6,
    total: data.length,
    ...overrides,
  },
})

describe('TransactionPage & TransactionDetail', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.resetAllMocks()
    vi.mocked(api.fetchCategories).mockResolvedValue([])
    vi.mocked(api.fetchProducts).mockResolvedValue([])
    vi.mocked(api.fetchEmployees).mockResolvedValue([])
    vi.mocked(api.fetchApplicants).mockResolvedValue([])
    vi.mocked(api.fetchAdminMe).mockResolvedValue({
      id: 1,
      name: 'Admin Erusea',
      email: 'admin@erusea.test',
      store,
    })
    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 2,
      name: 'Siti',
      email: 'siti@erusea.test',
      status: 'approved',
      role: 'Cashier',
      phone_num: null,
      permissions: [],
      store,
    })
    vi.mocked(api.fetchTransactionSummary).mockResolvedValue({
      today_total: 0,
      today_count: 0,
      recent: [],
    })
    vi.mocked(api.fetchTransactions).mockResolvedValue(makePage(sampleTransactions))
    vi.mocked(api.fetchTransaction).mockResolvedValue(sampleTransactions[0])
  })

  it('shows MainLayout for both admin and user, hiding New Transaction for admin and Employee Management for user', async () => {
    const user = userEvent.setup()

    sessionStorage.setItem('role', 'admin')
    window.history.pushState({}, '', '/dashboard')
    const { unmount } = render(<App />)

    const nav = await screen.findByRole('navigation', { name: 'Main navigation' })
    expect(within(nav).getByRole('link', { name: 'Employee Management' })).toBeInTheDocument()

    await user.click(within(nav).getByRole('link', { name: 'Transaction' }))
    expect(window.location.pathname).toBe('/transaction-history')
    expect(await screen.findByRole('heading', { name: 'Transaction History' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'New Transaction' })).not.toBeInTheDocument()
    unmount()

    sessionStorage.setItem('role', 'user')
    window.history.pushState({}, '', '/dashboard')
    render(<App />)

    const userNav = await screen.findByRole('navigation', { name: 'Main navigation' })
    expect(within(userNav).queryByRole('link', { name: 'Employee Management' })).not.toBeInTheDocument()

    await user.click(within(userNav).getByRole('link', { name: 'Transaction' }))
    expect(window.location.pathname).toBe('/transaction-history')
    expect(await screen.findByRole('button', { name: 'New Transaction' })).toBeInTheDocument()
  })

  it('redirects employees to /transactions when clicking New Transaction', async () => {
    sessionStorage.setItem('role', 'user')
    window.history.pushState({}, '', '/transaction-history')
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: 'New Transaction' }))
    expect(window.location.pathname).toBe('/transactions')
    expect(await screen.findByRole('heading', { name: 'Order List' })).toBeInTheDocument()
  })

  it('passes server-side method, date range, debounced search, and page filters to fetchTransactions', async () => {
    sessionStorage.setItem('role', 'user')
    vi.mocked(api.fetchTransactions).mockImplementation(async (filters = {}) => {
      if (filters.search === 'NONE') {
        return makePage([], { current_page: 1, last_page: 1, total: 0 })
      }
      if (filters.page === 2) {
        return makePage([sampleTransactions[1]], { current_page: 2, last_page: 3, total: 14 })
      }
      if (filters.method === 'cash' && filters.range === 'week') {
        return makePage([sampleTransactions[0]], { current_page: 1, last_page: 1, total: 1 })
      }
      if (filters.method === 'cash') {
        return makePage([sampleTransactions[0]], { current_page: 1, last_page: 1, total: 1 })
      }
      return makePage(sampleTransactions, { current_page: 1, last_page: 3, total: 14 })
    })

    window.history.pushState({}, '', '/transaction-history')
    const user = userEvent.setup()
    render(<App />)

    const list = await screen.findByRole('region', { name: 'Transactions list' })
    expect(await within(list).findByText('JKW023')).toBeInTheDocument()
    expect(
      screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === 'Show 1 through 2 transactions from 14 transactions.')
    ).toBeInTheDocument()

    // Hover Method -> Cash & Debit only (no QRIS)
    await user.hover(screen.getByRole('button', { name: 'Method' }))
    const methodMenu = screen.getByRole('menu', { name: 'Filter by method' })
    expect(within(methodMenu).queryByRole('menuitem', { name: 'QRIS' })).not.toBeInTheDocument()
    await user.click(within(methodMenu).getByRole('menuitem', { name: 'Cash' }))

    await waitFor(() =>
      expect(api.fetchTransactions).toHaveBeenLastCalledWith({
        search: undefined,
        method: 'cash',
        range: undefined,
        page: 1,
      })
    )

    // Hover Date -> This day, This week, This month
    await user.hover(screen.getByRole('button', { name: 'Date' }))
    const dateMenu = screen.getByRole('menu', { name: 'Filter by date' })
    await user.click(within(dateMenu).getByRole('menuitem', { name: 'This week' }))

    await waitFor(() =>
      expect(api.fetchTransactions).toHaveBeenLastCalledWith({
        search: undefined,
        method: 'cash',
        range: 'week',
        page: 1,
      })
    )

    // Clicking All resets method & range
    await user.click(screen.getByRole('button', { name: 'All' }))
    await waitFor(() =>
      expect(api.fetchTransactions).toHaveBeenLastCalledWith({
        search: undefined,
        method: undefined,
        range: undefined,
        page: 1,
      })
    )

    // Pagination Next page -> page 2
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    await waitFor(() =>
      expect(api.fetchTransactions).toHaveBeenLastCalledWith({
        search: undefined,
        method: undefined,
        range: undefined,
        page: 2,
      })
    )

    // Debounced search (300ms) resets to page 1 and shows empty state when no results
    await user.type(screen.getByRole('textbox', { name: 'Search transaction ID' }), 'NONE')
    await waitFor(
      () =>
        expect(api.fetchTransactions).toHaveBeenLastCalledWith({
          search: 'NONE',
          method: undefined,
          range: undefined,
          page: 1,
        }),
      { timeout: 1500 }
    )
    expect(await within(list).findByText('No transactions match your current filter.')).toBeInTheDocument()
  })

  it('shows an error with Try again when fetchTransactions fails', async () => {
    sessionStorage.setItem('role', 'admin')
    vi.mocked(api.fetchTransactions)
      .mockRejectedValueOnce(new ApiError(500, 'Server unavailable'))
      .mockResolvedValueOnce(makePage(sampleTransactions))

    window.history.pushState({}, '', '/transaction-history')
    const user = userEvent.setup()
    render(<App />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Server unavailable')

    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('JKW023')).toBeInTheDocument()
  })

  it('opens TransactionDetail via View Details, renders API fields, and handles 404', async () => {
    sessionStorage.setItem('role', 'admin')
    window.history.pushState({}, '', '/transaction-history')
    const user = userEvent.setup()
    const { unmount } = render(<App />)

    const list = await screen.findByRole('region', { name: 'Transactions list' })
    const row = (await within(list).findByText('JKW023')).closest('div')?.parentElement
    await user.click(within(row!).getByRole('button', { name: 'View Details' }))

    expect(window.location.pathname).toBe('/transaction-detail/JKW023')
    expect(await screen.findByRole('heading', { name: 'JKW023', level: 1 })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument()
    expect(api.fetchTransaction).toHaveBeenCalledWith('JKW023')
    expect(screen.getByText('Supardi')).toBeInTheDocument()
    expect(screen.getByText('Subtotal')).toBeInTheDocument()
    expect(screen.getByText('Rp 180.180')).toBeInTheDocument()
    expect(screen.getByText('Tax (PPN 11%)')).toBeInTheDocument()
    expect(screen.getByText('Rp 19.820')).toBeInTheDocument()
    expect(screen.getByText('Total Bill')).toBeInTheDocument()
    expect(screen.getByText('Rp 200.000')).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Back to transaction history' }))
    expect(window.location.pathname).toBe('/transaction-history')
    unmount()

    // Direct visit to unknown code shows Transaction not found.
    vi.mocked(api.fetchTransaction).mockRejectedValueOnce(new ApiError(404, 'Not found'))
    window.history.pushState({}, '', '/transaction-detail/MISSING')
    render(<App />)
    expect(await screen.findByText('Transaction not found.')).toBeInTheDocument()
  })
})
