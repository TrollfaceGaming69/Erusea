import axios from 'axios'
import {
  ApiError,
  createCategory,
  createProduct,
  createTransaction,
  deleteCategory,
  deleteProduct,
  fetchCategories,
  fetchMe,
  fetchProducts,
  fetchTransaction,
  fetchTransactions,
  inventoryBase,
  toFormData,
  updateCategory,
  updateProduct,
} from './api'

type SentRequest = { method?: string; url?: string; data?: unknown }

/** Answer every request with { data: reply } and record what was sent. */
const fakeServer = (reply: unknown = null) => {
  const sent: SentRequest[] = []
  vi.spyOn(axios.Axios.prototype, 'request').mockImplementation(async (config: SentRequest) => {
    sent.push(config)
    return { data: { message: 'OK', data: reply } }
  })
  return sent
}

/** The requests sent, without the one-time CSRF cookie request. */
const apiRequests = (sent: SentRequest[]) => sent.filter((request) => request.url !== '/sanctum/csrf-cookie')

const formFields = (data: unknown) => Object.fromEntries((data as FormData).entries())

afterEach(() => {
  vi.restoreAllMocks()
  sessionStorage.clear()
})

describe('inventoryBase', () => {
  it('uses the employee prefix for employees and the admin prefix otherwise', () => {
    expect(inventoryBase()).toBe('/api/admin')
    sessionStorage.setItem('role', 'admin')
    expect(inventoryBase()).toBe('/api/admin')
    sessionStorage.setItem('role', 'user')
    expect(inventoryBase()).toBe('/api/user')
  })
})

describe('toFormData', () => {
  it('leaves out undefined fields and sends null as an empty value', () => {
    const body = toFormData({ category_name: 'Bakery', unit: undefined, desc: null })

    expect(formFields(body)).toEqual({ category_name: 'Bakery', desc: '' })
  })

  it('sends numbers as text and booleans as 1 or 0', () => {
    const body = toFormData({ price: 12500.5, stock: 0, remove_image: true, other: false })

    expect(formFields(body)).toEqual({ price: '12500.5', stock: '0', remove_image: '1', other: '0' })
  })

  it('attaches files and adds _method for edits', () => {
    const image = new File(['x'], 'bread.webp', { type: 'image/webp' })
    const body = toFormData({ image }, 'PATCH')

    expect(body.get('_method')).toBe('PATCH')
    expect(body.get('image')).toBe(image)
  })
})

describe('inventory requests', () => {
  it('reads categories and products from the admin routes for an admin', async () => {
    const sent = fakeServer([])

    await expect(fetchCategories()).resolves.toEqual([])
    await fetchProducts()

    expect(sent.map((request) => [request.method, request.url])).toEqual([
      ['get', '/api/admin/categories'],
      ['get', '/api/admin/products'],
    ])
  })

  it('reads the inventory and the account from the employee routes for an employee', async () => {
    sessionStorage.setItem('role', 'user')
    const sent = fakeServer([])

    await fetchCategories()
    await fetchProducts()
    await fetchMe()

    expect(sent.map((request) => request.url)).toEqual(['/api/user/categories', '/api/user/products', '/api/user/me'])
  })

  it('creates a category as multipart form data', async () => {
    const sent = fakeServer({ id: 1 })
    const image = new File(['x'], 'bread.webp', { type: 'image/webp' })

    await expect(createCategory({ category_name: 'Bakery', unit: 'piece', desc: null, image })).resolves.toEqual({ id: 1 })

    const [request] = apiRequests(sent)
    expect(request.method).toBe('post')
    expect(request.url).toBe('/api/admin/categories')
    expect(formFields(request.data)).toEqual({ category_name: 'Bakery', unit: 'piece', desc: '', image })
  })

  it('edits a category with a POST that says PATCH, so the image is read', async () => {
    sessionStorage.setItem('role', 'user')
    const sent = fakeServer({ id: 4 })

    await updateCategory(4, { remove_image: true })

    const [request] = apiRequests(sent)
    expect(request.method).toBe('post')
    expect(request.url).toBe('/api/user/categories/4')
    expect(formFields(request.data)).toEqual({ _method: 'PATCH', remove_image: '1' })
  })

  it('creates and edits products the same way', async () => {
    const sent = fakeServer({ id: 9 })

    await createProduct({ id_cat: 2, product_name: 'Croissant', price: 45000, stock: 20, measurement_unit: 'piece' })
    await updateProduct(9, { stock: 3 })

    const [create, update] = apiRequests(sent)
    expect(create.url).toBe('/api/admin/products')
    expect(formFields(create.data)).toEqual({
      id_cat: '2',
      product_name: 'Croissant',
      price: '45000',
      stock: '20',
      measurement_unit: 'piece',
    })
    expect(update.method).toBe('post')
    expect(update.url).toBe('/api/admin/products/9')
    expect(formFields(update.data)).toEqual({ _method: 'PATCH', stock: '3' })
  })

  it('deletes categories and products with DELETE', async () => {
    const sent = fakeServer(null)

    await expect(deleteCategory(4)).resolves.toBeNull()
    await deleteProduct(9)

    expect(apiRequests(sent).map((request) => [request.method, request.url])).toEqual([
      ['delete', '/api/admin/categories/4'],
      ['delete', '/api/admin/products/9'],
    ])
  })
})

describe('transaction requests', () => {
  it('fetches paginated transactions with only set filters and returns data + meta', async () => {
    const sent: (SentRequest & { params?: unknown })[] = []
    const page = {
      data: [{ code: 'JKW001', transaction_date: '2026-12-10T10:00:00Z', payment_method: 'cash', cashier_name: 'Siti', subtotal: 10000, tax: 1100, total: 11100 }],
      meta: { current_page: 2, last_page: 3, per_page: 6, total: 15 },
    }
    vi.spyOn(axios.Axios.prototype, 'request').mockImplementation(async (config: SentRequest & { params?: unknown }) => {
      sent.push(config)
      return { data: page }
    })

    await expect(fetchTransactions({ search: 'JKW', method: 'cash', page: 2 })).resolves.toEqual(page)
    expect(sent[0].url).toBe('/api/admin/transactions')
    expect(sent[0].params).toEqual({ search: 'JKW', method: 'cash', page: 2 })
  })

  it('fetches a single transaction and creates a sale on /api/user/transactions', async () => {
    sessionStorage.setItem('role', 'user')
    const sent = fakeServer({ code: 'ABC123' })

    await fetchTransaction('ABC123')
    await createTransaction({
      transaction_code: 'ABC123',
      payment_method: 'debit',
      items: [{ id_product: 1, quantity: 2 }],
      total: 22200,
    })

    const [showReq, createReq] = apiRequests(sent)
    expect(showReq.method).toBe('get')
    expect(showReq.url).toBe('/api/user/transactions/ABC123')
    expect(createReq.method).toBe('post')
    expect(createReq.url).toBe('/api/user/transactions')
    expect(createReq.data).toEqual({
      transaction_code: 'ABC123',
      payment_method: 'debit',
      items: [{ id_product: 1, quantity: 2 }],
      total: 22200,
    })
  })

  it('preserves the response body on ApiError for 409 conflicts', async () => {
    const axiosError = Object.assign(new Error('Conflict'), {
      isAxiosError: true,
      response: {
        status: 409,
        data: { message: 'This order code is already used.', code_taken: true },
      },
    })
    vi.spyOn(axios.Axios.prototype, 'request').mockRejectedValue(axiosError)

    await expect(
      createTransaction({
        transaction_code: 'ABC123',
        payment_method: 'cash',
        items: [{ id_product: 1, quantity: 1 }],
        total: 10000,
      })
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      message: 'This order code is already used.',
      body: { message: 'This order code is already used.', code_taken: true },
    })

    expect(new ApiError(409, 'Conflict', {}, { code_taken: true }).body).toEqual({ code_taken: true })
  })
})
