import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

describe('App', () => {
  beforeEach(() => {
    localStorage.clear()
    window.history.pushState({}, '', '/')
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

  it('sends a newly registered admin to store creation', async () => {
    window.history.pushState({}, '', '/login?type=admin')
    const user = userEvent.setup()
    render(<App />)

    await user.type(screen.getByLabelText(/name/i), 'Budi Santoso')
    await user.type(screen.getByLabelText(/email/i), 'budi@ambashop.id')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.type(screen.getByLabelText(/^password/i), 'secret123!')
    await user.type(screen.getByLabelText(/confirm password/i), 'secret123!')
    await user.click(screen.getByRole('button', { name: 'Register' }))

    expect(window.location.pathname).toBe('/store-creation')
    expect(screen.getByRole('heading', { name: 'Complete your store info' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument()
    expect(localStorage.getItem('role')).toBe('admin')
  })

  it('sends a newly registered employee to the dashboard', async () => {
    window.history.pushState({}, '', '/login?type=user')
    const user = userEvent.setup()
    render(<App />)

    await user.type(screen.getByLabelText(/name/i), 'Budi Santoso')
    await user.type(screen.getByLabelText(/email/i), 'budi@ambashop.id')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.type(screen.getByLabelText(/^password/i), 'secret123!')
    await user.type(screen.getByLabelText(/confirm password/i), 'secret123!')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.type(screen.getByLabelText(/verification code/i), 'STORE01')
    await user.click(screen.getByRole('button', { name: 'Register' }))

    expect(window.location.pathname).toBe('/dashboard')
    expect(screen.getByRole('button', { name: 'Start a new transaction' })).toBeInTheDocument()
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

  it('manages an employee shift, role and attendance from the employee list', async () => {
    window.history.pushState({}, '', '/employee-management')
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Manage Budi Santoso' }))
    const dialog = screen.getByRole('dialog', { name: 'Manage Employee' })
    expect(within(dialog).getByRole('tab', { name: 'Shift' })).toHaveAttribute('aria-selected', 'true')
    expect(within(dialog).getByText('budi@ambashop.id')).toBeInTheDocument()

    // Shift: off days disable their times, and times are formatted as HH:MM
    expect(within(dialog).getByLabelText('Monday start time')).toHaveValue('08:00')
    expect(within(dialog).getByLabelText('Saturday off')).toBeChecked()
    expect(within(dialog).getByLabelText('Saturday start time')).toBeDisabled()
    await user.click(within(dialog).getByLabelText('Saturday off'))
    expect(within(dialog).getByLabelText('Saturday start time')).toBeEnabled()
    await user.type(within(dialog).getByLabelText('Saturday start time'), '1300')
    expect(within(dialog).getByLabelText('Saturday start time')).toHaveValue('13:00')
    await user.type(within(dialog).getByLabelText('Saturday end time'), '1000')

    // Role and permissions
    await user.click(within(dialog).getByRole('tab', { name: 'Role' }))
    expect(within(dialog).getByRole('button', { name: 'Cashier' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(dialog).getByRole('button', { name: 'Manager' }))
    await user.click(within(dialog).getByRole('button', { name: 'View Finance' }))
    expect(within(dialog).getByRole('button', { name: 'View Finance' })).toHaveAttribute('aria-pressed', 'true')

    // Attendance, reached with the arrow keys
    await user.click(within(dialog).getByRole('tab', { name: 'Role' }))
    await user.keyboard('{ArrowRight}')
    expect(within(dialog).getByRole('tab', { name: 'Attendance' })).toHaveAttribute('aria-selected', 'true')
    expect(within(dialog).getByRole('tab', { name: 'Attendance' })).toHaveFocus()
    const summary = within(dialog).getByRole('list', { name: 'Attendance summary' })
    expect(summary).toHaveTextContent('4Present')
    expect(summary).toHaveTextContent('0Late')
    expect(summary).toHaveTextContent('1Absent')
    expect(within(dialog).getByRole('row', { name: '2026-09-08 13:00 21:02 Present' })).toBeInTheDocument()
    expect(within(dialog).getByRole('row', { name: '2026-09-04 Not recorded Not recorded Absent' })).toBeInTheDocument()

    // Saving with an invalid shift goes back to the Shift tab
    await user.click(within(dialog).getByRole('button', { name: 'Save all changes' }))
    expect(within(dialog).getByRole('tab', { name: 'Shift' })).toHaveAttribute('aria-selected', 'true')
    expect(within(dialog).getByText('End time must be after start time')).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText('Saturday end time'))
    await user.type(within(dialog).getByLabelText('Saturday end time'), '1800')
    await user.click(within(dialog).getByRole('button', { name: 'Save all changes' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: /Budi Santoso/ })).getByText('Manager')).toBeInTheDocument()

    // Reopening shows the saved changes
    await user.click(screen.getByRole('button', { name: 'Manage Budi Santoso' }))
    expect(screen.getByLabelText('Saturday off')).not.toBeChecked()
    expect(screen.getByLabelText('Saturday end time')).toHaveValue('18:00')
    await user.click(screen.getByRole('tab', { name: 'Role' }))
    expect(screen.getByRole('button', { name: 'Manager' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'View Finance' })).toHaveAttribute('aria-pressed', 'true')

    // Closing without saving discards the edits
    await user.click(screen.getByRole('button', { name: 'Cashier' }))
    await user.click(screen.getByRole('button', { name: 'Close manage employee overlay' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: /Budi Santoso/ })).getByText('Manager')).toBeInTheDocument()
  })
})
