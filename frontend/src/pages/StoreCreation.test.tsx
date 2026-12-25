import { render, screen } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AccountProvider } from '../context/AccountContext'
import { InventoryProvider } from '../context/InventoryContext'
import * as api from '../lib/api'
import { ApiError } from '../lib/api'
import StoreCreation from './StoreCreation'

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>()
  return { ...actual, createStore: vi.fn() }
})

const createdStore = {
  id: 1,
  store_name: 'Toko Erusea',
  store_code: 'erusea-123',
  store_category: 'Grocery',
  currency: 'IDR',
}

const renderStoreCreation = () =>
  render(
    <MemoryRouter initialEntries={['/store-creation']}>
      <InventoryProvider>
        <AccountProvider>
          <Routes>
            <Route path="/store-creation" element={<StoreCreation />} />
            <Route path="/dashboard" element={<h1>Dashboard page</h1>} />
          </Routes>
        </AccountProvider>
      </InventoryProvider>
    </MemoryRouter>
  )

const clickNext = (user: UserEvent) => user.click(screen.getByRole('button', { name: 'Next' }))

/** Fill in every step with valid answers and stop on the store code step. */
const fillStoreDetails = async (user: UserEvent) => {
  await user.click(screen.getByRole('button', { name: 'Start' }))
  await user.type(screen.getByRole('textbox', { name: 'Add your store name' }), '  Toko Erusea  ')
  await clickNext(user)
  await user.click(screen.getByRole('combobox', { name: 'Pick your store category' }))
  await user.click(screen.getByRole('option', { name: 'Grocery' }))
  await clickNext(user)
  await user.click(screen.getByRole('combobox', { name: 'Select your currency type' }))
  await user.click(screen.getByRole('option', { name: 'IDR' }))
  await clickNext(user)
  await user.type(screen.getByRole('textbox', { name: 'Create your store code' }), 'erusea-123')
}

describe('StoreCreation', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(api.createStore).mockResolvedValue(createdStore)
  })

  it('shows one step at a time and moves to the next step on each button', async () => {
    const user = userEvent.setup()
    renderStoreCreation()

    expect(screen.getByRole('heading', { name: 'Complete your store info' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Add your store name' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Start' }))
    expect(screen.getByRole('heading', { name: 'Add your store name' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Complete your store info' })).not.toBeInTheDocument()

    await user.type(screen.getByRole('textbox', { name: 'Add your store name' }), 'Erusea Mart')
    await clickNext(user)
    expect(screen.getByRole('heading', { name: 'Pick your store category' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Add your store name' })).not.toBeInTheDocument()
  })

  it('picks a store category and a currency from the dropdowns', async () => {
    const user = userEvent.setup()
    renderStoreCreation()
    await user.click(screen.getByRole('button', { name: 'Start' }))
    await user.type(screen.getByRole('textbox', { name: 'Add your store name' }), 'Erusea Mart')
    await clickNext(user)

    // Clicking opens the list, and the chosen option replaces the label
    const category = screen.getByRole('combobox', { name: 'Pick your store category' })
    expect(category).toHaveTextContent('Store category')
    expect(category).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

    await user.click(category)
    expect(category).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getAllByRole('option')).toHaveLength(10)
    await user.click(screen.getByRole('option', { name: 'Grocery' }))
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(category).toHaveTextContent('Grocery')

    // Clicking outside closes the list without changing the choice
    await user.click(category)
    expect(screen.getByRole('option', { name: 'Grocery' })).toHaveAttribute('aria-selected', 'true')
    await user.click(screen.getByRole('heading', { name: 'Pick your store category' }))
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(category).toHaveTextContent('Grocery')

    // Keyboard: arrows move the highlight, Enter picks, Escape closes
    await user.tab()
    expect(category).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(category).toHaveAttribute('aria-activedescendant', screen.getByRole('option', { name: 'Grocery' }).id)
    await user.keyboard('{ArrowDown}{ArrowDown}')
    expect(category).toHaveAttribute('aria-activedescendant', screen.getByRole('option', { name: 'Food' }).id)
    await user.keyboard('{Enter}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(category).toHaveTextContent('Food')

    await user.keyboard(' ')
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(category).toHaveFocus()

    // Currency offers USD and IDR
    await clickNext(user)
    const currency = screen.getByRole('combobox', { name: 'Select your currency type' })
    expect(currency).toHaveTextContent('Currency')
    await user.click(currency)
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['USD', 'IDR'])
    await user.click(screen.getByRole('option', { name: 'IDR' }))
    expect(currency).toHaveTextContent('IDR')
  })

  it('requires each field before moving to the next step', async () => {
    const user = userEvent.setup()
    renderStoreCreation()
    const next = () => clickNext(user)
    await user.click(screen.getByRole('button', { name: 'Start' }))

    // Store name: anything goes except a blank name
    const storeName = screen.getByRole('textbox', { name: 'Add your store name' })
    await next()
    expect(storeName).toBeInvalid()
    expect(storeName).toHaveAccessibleDescription('Store name is required')
    await user.type(storeName, '   ')
    expect(storeName).not.toBeInvalid()
    expect(storeName).toHaveAccessibleDescription('This is what the name of your store will be')
    await next()
    expect(storeName).toHaveAccessibleDescription('Store name is required')
    await user.clear(storeName)
    await user.type(storeName, 'Toko #1 (Erusea) 24/7')
    await next()

    // Store category
    const category = screen.getByRole('combobox', { name: 'Pick your store category' })
    await next()
    expect(category).toBeInvalid()
    expect(category).toHaveAccessibleDescription('Please select a store category')
    await user.click(category)
    await user.click(screen.getByRole('option', { name: 'Grocery' }))
    expect(category).not.toBeInvalid()
    expect(category).toHaveAccessibleDescription('Select what type is your store')
    await next()

    // Currency
    const currency = screen.getByRole('combobox', { name: 'Select your currency type' })
    await next()
    expect(currency).toBeInvalid()
    expect(currency).toHaveAccessibleDescription('Please select a currency')
    await user.click(currency)
    await user.click(screen.getByRole('option', { name: 'USD' }))
    await next()

    // Store code: at least 8 characters with a letter, a number and a special character
    const storeCode = screen.getByRole('textbox', { name: 'Create your store code' })
    expect(storeCode).toHaveAccessibleDescription(/at least 8 characters long/)
    await next()
    expect(storeCode).toBeInvalid()
    expect(storeCode).toHaveAccessibleDescription('Store code is required')
    const invalidCodes = [
      'erusea123', // no special character
      'erusea!!', // no number
      '123!!!!!', // no letter
      'erusea 123', // a space isn't a special character
      'eru-123', // 7 characters
      'a1!     ', // spaces at the end don't count toward the length
    ]
    for (const code of invalidCodes) {
      await user.clear(storeCode)
      await user.type(storeCode, code)
      await next()
      expect(storeCode).toHaveAccessibleDescription(
        'Store code must be at least 8 characters and contain a letter, a number and a special character'
      )
    }
    expect(api.createStore).not.toHaveBeenCalled()

    await user.clear(storeCode)
    await user.type(storeCode, 'eru-1234') // exactly 8 characters
    await next()
    expect(await screen.findByRole('heading', { name: 'Its all sets, start to manage your store now' })).toBeInTheDocument()
  })

  it('sends the store details to the API and finishes on the dashboard', async () => {
    const user = userEvent.setup()
    renderStoreCreation()
    await fillStoreDetails(user)
    await clickNext(user)

    expect(await screen.findByRole('heading', { name: 'Its all sets, start to manage your store now' })).toBeInTheDocument()
    expect(api.createStore).toHaveBeenCalledOnce()
    expect(api.createStore).toHaveBeenCalledWith({
      store_name: 'Toko Erusea',
      store_category: 'Grocery',
      currency: 'IDR',
      store_code: 'erusea-123',
    })

    await user.click(screen.getByRole('button', { name: 'Finish' }))
    expect(screen.getByRole('heading', { name: 'Dashboard page' })).toBeInTheDocument()
  })

  it('shows a taken store code under the store code field', async () => {
    vi.mocked(api.createStore).mockRejectedValueOnce(
      new ApiError(422, 'This store code is already taken', { store_code: 'This store code is already taken' })
    )
    const user = userEvent.setup()
    renderStoreCreation()
    await fillStoreDetails(user)
    await clickNext(user)

    const storeCode = screen.getByRole('textbox', { name: 'Create your store code' })
    expect(await screen.findByText('This store code is already taken')).toBeInTheDocument()
    expect(storeCode).toBeInvalid()
    expect(storeCode).toHaveAccessibleDescription('This store code is already taken')

    await user.clear(storeCode)
    await user.type(storeCode, 'erusea-456')
    await clickNext(user)
    expect(await screen.findByRole('heading', { name: 'Its all sets, start to manage your store now' })).toBeInTheDocument()
  })

  it('goes back to the step whose field the API rejected', async () => {
    vi.mocked(api.createStore).mockRejectedValueOnce(
      new ApiError(422, 'Store name must not be longer than 255 characters', {
        store_name: 'Store name must not be longer than 255 characters',
      })
    )
    const user = userEvent.setup()
    renderStoreCreation()
    await fillStoreDetails(user)
    await clickNext(user)

    const storeName = await screen.findByRole('textbox', { name: 'Add your store name' })
    expect(storeName).toHaveAccessibleDescription('Store name must not be longer than 255 characters')
  })

  it('finishes when the admin already has a store', async () => {
    vi.mocked(api.createStore).mockRejectedValueOnce(new ApiError(409, 'You have already created your store.'))
    const user = userEvent.setup()
    renderStoreCreation()
    await fillStoreDetails(user)
    await clickNext(user)

    expect(await screen.findByRole('heading', { name: 'Its all sets, start to manage your store now' })).toBeInTheDocument()
  })

  it('shows other errors on the store code step', async () => {
    vi.mocked(api.createStore).mockRejectedValueOnce(new ApiError(401, 'You need to log in as an admin first.'))
    const user = userEvent.setup()
    renderStoreCreation()
    await fillStoreDetails(user)
    await clickNext(user)

    expect(await screen.findByText('You need to log in as an admin first.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Create your store code' })).toBeInTheDocument()
  })
})
