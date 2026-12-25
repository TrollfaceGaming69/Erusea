import {
  IMAGE_SIZE_MESSAGE,
  IMAGE_TYPE_MESSAGE,
  imageKitSrcSet,
  imageKitUrl,
  prepareImageForUpload,
  validateImageFile,
} from './image'

const IMAGEKIT_URL = 'https://ik.imagekit.io/erusea/Erusea/Products/store-1-tea_abc.webp'

const fileOfSize = (bytes: number, type = 'image/jpeg', name = 'photo.jpg') =>
  new File([new Uint8Array(bytes)], name, { type })

describe('validateImageFile', () => {
  it('accepts JPG, PNG and WebP files up to exactly 2 MB', () => {
    expect(validateImageFile(fileOfSize(2 * 1024 * 1024))).toBeNull()
    expect(validateImageFile(fileOfSize(10, 'image/png', 'a.png'))).toBeNull()
    expect(validateImageFile(fileOfSize(10, 'image/webp', 'a.webp'))).toBeNull()
  })

  it('rejects a file over 2 MB', () => {
    expect(validateImageFile(fileOfSize(2 * 1024 * 1024 + 1))).toBe(IMAGE_SIZE_MESSAGE)
  })

  it('rejects other file types before checking the size', () => {
    expect(validateImageFile(fileOfSize(10, 'image/gif', 'a.gif'))).toBe(IMAGE_TYPE_MESSAGE)
    expect(validateImageFile(fileOfSize(5 * 1024 * 1024, 'application/pdf', 'a.pdf'))).toBe(IMAGE_TYPE_MESSAGE)
  })
})

describe('imageKitUrl', () => {
  it('asks ImageKit for the displayed size at quality 80', () => {
    expect(imageKitUrl(IMAGEKIT_URL, 174, 120)).toBe(`${IMAGEKIT_URL}?tr=w-174,h-120,q-80`)
  })

  it('keeps the whole image inside the box for contain', () => {
    expect(imageKitUrl(IMAGEKIT_URL, 200, 132, 'contain')).toBe(`${IMAGEKIT_URL}?tr=w-200,h-132,q-80,c-at_max`)
  })

  it('adds to an existing query string', () => {
    expect(imageKitUrl(`${IMAGEKIT_URL}?updatedAt=1`, 56, 56)).toBe(`${IMAGEKIT_URL}?updatedAt=1&tr=w-56,h-56,q-80`)
  })

  it('leaves URLs that are not on ImageKit unchanged', () => {
    expect(imageKitUrl('blob:http://localhost:5173/1234', 56, 56)).toBe('blob:http://localhost:5173/1234')
    expect(imageKitUrl('https://example.com/a.jpg', 56, 56)).toBe('https://example.com/a.jpg')
    expect(imageKitUrl('/logo.png', 56, 56)).toBe('/logo.png')
  })
})

describe('imageKitSrcSet', () => {
  it('lists a 1x and a 2x version', () => {
    expect(imageKitSrcSet(IMAGEKIT_URL, 56, 56)).toBe(
      `${IMAGEKIT_URL}?tr=w-56,h-56,q-80 1x, ${IMAGEKIT_URL}?tr=w-112,h-112,q-80 2x`,
    )
  })

  it('is undefined for URLs that are not on ImageKit', () => {
    expect(imageKitSrcSet('blob:http://localhost:5173/1234', 56, 56)).toBeUndefined()
  })
})

describe('prepareImageForUpload', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  /** Pretend the browser can decode a width × height image and encode WebP blobs of the given size. */
  const stubCanvas = (width: number, height: number, blob: Blob | null) => {
    const close = vi.fn()
    const drawImage = vi.fn()
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width, height, close })))
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
    const toBlob = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation(function (this: HTMLCanvasElement, callback: BlobCallback) {
        callback(blob)
      })
    return { close, drawImage, toBlob }
  }

  it('returns the original file when the browser cannot decode images', async () => {
    vi.stubGlobal('createImageBitmap', undefined)
    const file = fileOfSize(1000)

    await expect(prepareImageForUpload(file)).resolves.toBe(file)
  })

  it('shrinks the longest side to 1200 pixels and saves it as WebP', async () => {
    const { close, drawImage, toBlob } = stubCanvas(3000, 1500, new Blob([new Uint8Array(100)], { type: 'image/webp' }))

    const result = await prepareImageForUpload(fileOfSize(5000, 'image/jpeg', 'croissant.photo.jpg'))

    expect(result.name).toBe('croissant.photo.webp')
    expect(result.type).toBe('image/webp')
    expect(result.size).toBe(100)
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1200, 600)
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/webp', 0.85)
    expect(close).toHaveBeenCalled()
  })

  it('does not enlarge a small image', async () => {
    const { drawImage } = stubCanvas(400, 300, new Blob([new Uint8Array(10)], { type: 'image/webp' }))

    await prepareImageForUpload(fileOfSize(5000))

    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 400, 300)
  })

  it('keeps the original when the WebP version would not be smaller', async () => {
    stubCanvas(400, 300, new Blob([new Uint8Array(6000)], { type: 'image/webp' }))
    const file = fileOfSize(5000)

    await expect(prepareImageForUpload(file)).resolves.toBe(file)
  })

  it('keeps the original when the browser cannot encode WebP', async () => {
    stubCanvas(400, 300, new Blob([new Uint8Array(10)], { type: 'image/png' }))
    const file = fileOfSize(5000)

    await expect(prepareImageForUpload(file)).resolves.toBe(file)
  })

  it('keeps the original when the image cannot be decoded', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => {
      throw new Error('Unsupported image')
    }))
    const file = fileOfSize(5000)

    await expect(prepareImageForUpload(file)).resolves.toBe(file)
  })
})
