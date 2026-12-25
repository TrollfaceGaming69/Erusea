import { fireEvent, render, screen } from '@testing-library/react'
import InventoryImage from './InventoryImage'

const IMAGEKIT_URL = 'https://ik.imagekit.io/erusea/Erusea/Products/store-1-tea_abc.webp'

describe('InventoryImage', () => {
  it('asks ImageKit for the shown size with a 2x version, and loads lazily', () => {
    render(<InventoryImage src={IMAGEKIT_URL} alt="Tea" width={174} height={120} className="w-43.5 h-30" />)
    const image = screen.getByRole('img', { name: 'Tea' })

    expect(image).toHaveAttribute('src', `${IMAGEKIT_URL}?tr=w-174,h-120,q-80`)
    expect(image).toHaveAttribute('srcset', `${IMAGEKIT_URL}?tr=w-174,h-120,q-80 1x, ${IMAGEKIT_URL}?tr=w-348,h-240,q-80 2x`)
    expect(image).toHaveAttribute('loading', 'lazy')
    expect(image).toHaveAttribute('decoding', 'async')
    expect(image).toHaveAttribute('width', '174')
    expect(image).toHaveAttribute('height', '120')
    expect(image).toHaveClass('object-cover')
    expect(image.parentElement).toHaveClass('w-43.5', 'h-30')
  })

  it('shows a pulsing skeleton until the image has loaded', () => {
    render(<InventoryImage src={IMAGEKIT_URL} alt="Tea" width={56} height={56} />)
    const image = screen.getByRole('img', { name: 'Tea' })

    expect(screen.getByTestId('image-skeleton')).toHaveClass('animate-pulse')
    expect(image).toHaveClass('opacity-0')

    fireEvent.load(image)

    expect(screen.queryByTestId('image-skeleton')).not.toBeInTheDocument()
    expect(image).toHaveClass('opacity-100')
  })

  it('shows the package icon without an image', () => {
    const { container } = render(<InventoryImage src="" alt="Tea" width={56} height={56} className="w-14 h-14" />)

    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.queryByTestId('image-skeleton')).not.toBeInTheDocument()
    expect(container.firstElementChild).toHaveClass('w-14', 'h-14', 'bg-bg')
    expect(container.querySelector('svg')).toBeInTheDocument()
  })

  it('shows the package icon when the image fails to load', () => {
    const { container } = render(<InventoryImage src={IMAGEKIT_URL} alt="Tea" width={56} height={56} />)

    fireEvent.error(screen.getByRole('img', { name: 'Tea' }))

    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(container.querySelector('svg')).toBeInTheDocument()
  })

  it('keeps the whole image visible for contain', () => {
    render(<InventoryImage src={IMAGEKIT_URL} alt="Tea" width={200} height={132} fit="contain" />)
    const image = screen.getByRole('img', { name: 'Tea' })

    expect(image).toHaveAttribute('src', `${IMAGEKIT_URL}?tr=w-200,h-132,q-80,c-at_max`)
    expect(image).toHaveClass('object-contain')
  })

  it('shows a skeleton again for a new image', () => {
    const { rerender } = render(<InventoryImage src={IMAGEKIT_URL} alt="Tea" width={56} height={56} />)
    fireEvent.load(screen.getByRole('img', { name: 'Tea' }))

    rerender(<InventoryImage src={`${IMAGEKIT_URL}?v=2`} alt="Tea" width={56} height={56} />)

    expect(screen.getByTestId('image-skeleton')).toBeInTheDocument()
  })
})
