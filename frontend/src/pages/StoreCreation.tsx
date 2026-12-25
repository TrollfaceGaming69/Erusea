import { ChevronDown } from "lucide-react"
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react"
import { useNavigate } from "react-router-dom"
import { useAccount } from "../context/AccountContext"
import { ApiError, createStore } from "../lib/api"


// Steps built so far. Raise this when you add the next step.
const totalSteps = 6

const storeCategories = [
  "Grocery",
  "Beverages",
  "Food",
  "Hardware",
  "Electronics",
  "Bakery",
  "Pharmacy",
  "Clothing",
  "Stationery",
  "Other",
]

const currencies = ["USD", "IDR"]

const storeCodeMinLength = 8

// Follows the rule shown under the store code input. Whether the code is
// unique can only be checked by the backend.
const getStoreCodeError = (code: string) => {
  const trimmedCode = code.trim()
  if (!trimmedCode) return "Store code is required"
  // Spaces at either end don't count toward the length
  const isLongEnough = trimmedCode.length >= storeCodeMinLength
  const hasLetter = /[a-zA-Z]/.test(code)
  const hasNumber = /\d/.test(code)
  // Spaces don't count as a special character
  const hasSpecialCharacter = /[^a-zA-Z\d\s]/.test(code)
  if (!isLongEnough || !hasLetter || !hasNumber || !hasSpecialCharacter) {
    return `Store code must be at least ${storeCodeMinLength} characters and contain a letter, a number and a special character`
  }
  return null
}

type DropdownProps = {
  labelId: string
  describedBy: string
  hasError: boolean
  placeholder: string
  options: string[]
  value: string | null
  onChange: (option: string) => void
}

// Opens on click and closes on a click outside. The arrow keys, Enter, Space
// and Escape work like a native select.
const Dropdown = ({ labelId, describedBy, hasError, placeholder, options, value, onChange }: DropdownProps) => {
  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const optionRefs = useRef<(HTMLLIElement | null)[]>([])
  const listboxId = useId()

  useEffect(() => {
    if (!isOpen) return
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false)
    }
    document.addEventListener("pointerdown", closeOnOutsideClick)
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick)
  }, [isOpen])

  // Keeps the highlighted option visible when the list scrolls
  useEffect(() => {
    if (isOpen) optionRefs.current[activeIndex]?.scrollIntoView?.({ block: "nearest" })
  }, [isOpen, activeIndex])

  const open = () => {
    setActiveIndex(value === null ? 0 : Math.max(options.indexOf(value), 0))
    setIsOpen(true)
  }

  const select = (option: string) => {
    onChange(option)
    setIsOpen(false)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!isOpen) {
      // Enter and Space open the list through the button's own click
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault()
        open()
      }
      return
    }

    const lastIndex = options.length - 1
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault()
        setActiveIndex((index) => Math.min(index + 1, lastIndex))
        break
      case "ArrowUp":
        event.preventDefault()
        setActiveIndex((index) => Math.max(index - 1, 0))
        break
      case "Home":
        event.preventDefault()
        setActiveIndex(0)
        break
      case "End":
        event.preventDefault()
        setActiveIndex(lastIndex)
        break
      case "Enter":
      case " ":
        event.preventDefault()
        select(options[activeIndex])
        break
      case "Escape":
        event.preventDefault()
        setIsOpen(false)
        break
      case "Tab":
        setIsOpen(false)
        break
    }
  }

  return (
    <div ref={containerRef} className="relative mt-5">
      <button
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-labelledby={labelId}
        aria-describedby={describedBy}
        aria-invalid={hasError}
        aria-activedescendant={isOpen ? `${listboxId}-${activeIndex}` : undefined}
        onClick={() => {
          if (isOpen) setIsOpen(false)
          else open()
        }}
        onKeyDown={handleKeyDown}
        className={`h-20 w-full flex justify-between items-center bg-containerbg border rounded-xl px-8 text-left cursor-pointer ${
          hasError ? "border-warning" : "border-stroke"
        }`}
      >
        <span className="text-[16px]">{value ?? placeholder}</span>
        <ChevronDown
          size={28}
          strokeWidth={2.5}
          aria-hidden="true"
          className={`shrink-0 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {isOpen && (
        <ul
          id={listboxId}
          role="listbox"
          aria-labelledby={labelId}
          className="absolute inset-x-0 top-full z-10 mt-2 max-h-80 overflow-y-auto bg-containerbg border border-stroke rounded-xl py-2 shadow-lg"
        >
          {options.map((option, index) => (
            <li
              key={option}
              ref={(element) => {
                optionRefs.current[index] = element
              }}
              id={`${listboxId}-${index}`}
              role="option"
              aria-selected={option === value}
              // Keeps focus on the dropdown button while an option is clicked
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => select(option)}
              className={`px-8 py-3.5 text-[16px] cursor-pointer hover:bg-secaccent ${
                index === activeIndex ? "bg-secaccent" : ""
              } ${option === value ? "text-accent font-medium" : ""}`}
            >
              {option}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// The step that asks for each field the API can reject
const stepByApiField: Record<string, number> = {
  store_name: 2,
  store_category: 3,
  currency: 4,
  store_code: 5,
}

const StoreCreation = () => {
  const navigate = useNavigate()
  const { refresh } = useAccount()
  const [step, setStep] = useState(1)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [storeName, setStoreName] = useState("")
  const [storeCategory, setStoreCategory] = useState<string | null>(null)
  const [currency, setCurrency] = useState<string | null>(null)
  const [storeCode, setStoreCode] = useState("")
  // Only one step is shown at a time, so one error is enough
  const [error, setError] = useState<string | null>(null)

  const getStepError = () => {
    if (step === 2 && !storeName.trim()) return "Store name is required"
    if (step === 3 && !storeCategory) return "Please select a store category"
    if (step === 4 && !currency) return "Please select a currency"
    if (step === 5) return getStoreCodeError(storeCode)
    return null
  }

  // Sends the whole form once the store code step passes. A field the API
  // rejects takes the user back to the step that asks for it.
  const submitStore = async () => {
    setIsSubmitting(true)
    try {
      await createStore({
        store_name: storeName.trim(),
        store_category: storeCategory ?? "",
        currency: currency ?? "",
        store_code: storeCode.trim(),
      })
      setStep(6)
    } catch (submitError) {
      if (!(submitError instanceof ApiError)) {
        setError("Something went wrong. Please try again.")
      } else if (submitError.status === 409) {
        // The admin already has a store, so there is nothing left to set up
        setStep(6)
      } else {
        const rejectedField = Object.keys(submitError.fieldErrors).find((field) => field in stepByApiField)
        if (rejectedField) {
          setStep(stepByApiField[rejectedField])
          setError(submitError.fieldErrors[rejectedField])
        } else {
          setError(submitError.message)
        }
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const goToNextStep = async () => {
    if (isSubmitting) return
    const stepError = getStepError()
    setError(stepError)
    if (stepError) return
    if (step === 5) {
      await submitStore()
    } else if (step < totalSteps) {
      setStep(step + 1)
    }
  }

  // Reloads the account first, so RequireAuth knows the store exists
  const finish = () => {
    refresh()
    navigate("/dashboard")
  }

  const fieldBorder = error ? "border-warning" : "border-stroke"
  const hintColor = error ? "text-warning" : "text-textsecondary"

  return (
    <div className="w-full max-w-232.5">
      {step === 1 && (
        <div className="flex flex-col items-center">
            <h1 className="font-bold text-[32px] text-center">Complete your store info</h1>
            <button
            type="button"
            className="bg-accent text-white font-medium text-xl rounded-[10px] w-full max-w-100 h-16 mt-12 cursor-pointer"
            disabled={isSubmitting} onClick={() => void goToNextStep()}
            >
                Start
            </button>
        </div>
      )}

      {step === 2 && (
        <div className="flex flex-col">
            <div className="flex flex-col">
              <h1 id="store-name-label" className="font-bold text-[32px]">Add your store name</h1>
              <input
                type="text"
                placeholder="yourstorename"
                aria-labelledby="store-name-label"
                aria-describedby="store-name-hint"
                aria-invalid={Boolean(error)}
                value={storeName}
                onChange={(event) => {
                  setStoreName(event.target.value)
                  setError(null)
                }}
                className={`mt-5 h-20 w-full bg-containerbg border rounded-xl px-6 text-[20px] placeholder:text-textsecondary ${fieldBorder}`}
              />
              <p id="store-name-hint" aria-live="polite" className={`mt-3 text-[20px] ${hintColor}`}>
                {error ?? "This is what the name of your store will be"}
              </p>
            </div>

            <button
            type="button"
            className="bg-accent text-white font-medium text-xl rounded-[10px] w-full max-w-100 h-16 mt-10 self-center cursor-pointer"
            disabled={isSubmitting} onClick={() => void goToNextStep()}
            >
              Next
            </button>
        </div>
      )}

      {step === 3 && (
        <div className="flex flex-col">
            <div className="flex flex-col">
              <h1 id="store-category-label" className="font-bold text-[32px]">Pick your store category</h1>
              <Dropdown
                labelId="store-category-label"
                describedBy="store-category-hint"
                hasError={Boolean(error)}
                placeholder="Store category"
                options={storeCategories}
                value={storeCategory}
                onChange={(option) => {
                  setStoreCategory(option)
                  setError(null)
                }}
              />
              <p id="store-category-hint" aria-live="polite" className={`mt-3 text-[20px] ${hintColor}`}>
                {error ?? "Select what type is your store"}
              </p>
            </div>

            <button
            type="button"
            className="bg-accent text-white font-medium text-xl rounded-[10px] w-full max-w-100 h-16 mt-10 self-center cursor-pointer"
            disabled={isSubmitting} onClick={() => void goToNextStep()}
            >
              Next
            </button>
        </div>
      )}

      {
        step === 4 && (
          <div className="flex flex-col">
            <div className="flex flex-col">
              <h1 id="currency-label" className="font-bold text-[32px]">Select your currency type</h1>
              <Dropdown
                labelId="currency-label"
                describedBy="currency-hint"
                hasError={Boolean(error)}
                placeholder="Currency"
                options={currencies}
                value={currency}
                onChange={(option) => {
                  setCurrency(option)
                  setError(null)
                }}
              />
              <p id="currency-hint" aria-live="polite" className={`mt-3 text-[20px] ${hintColor}`}>
                {error ?? "Select the type of currency you accept as payment."}
              </p>
            </div>

             <button
            type="button"
            className="bg-accent text-white font-medium text-xl rounded-[10px] w-full max-w-100 h-16 mt-10 self-center cursor-pointer"
            disabled={isSubmitting} onClick={() => void goToNextStep()}
            >
              Next
            </button>
          </div>
        )
      }

      {step === 5 && (
        <div className="flex flex-col">
            <div className="flex flex-col">
              <h1 id="store-code-label" className="font-bold text-[32px]">Create your store code</h1>
              <input
                type="text"
                placeholder="Enter your store code"
                aria-labelledby="store-code-label"
                aria-describedby="store-code-hint"
                aria-invalid={Boolean(error)}
                value={storeCode}
                onChange={(event) => {
                  setStoreCode(event.target.value)
                  setError(null)
                }}
                className={`mt-5 h-20 w-full bg-containerbg border rounded-xl px-6 text-[20px] placeholder:text-textsecondary ${fieldBorder}`}
              />
              <p id="store-code-hint" aria-live="polite" className={`mt-3 text-[20px] ${hintColor}`}>
                {error ?? `The store code will be used by your employee to register their account. Your code must be unique, at least ${storeCodeMinLength} characters long, and have a combination of letter, number, and special character`}
              </p>
            </div>

            <button
            type="button"
            className="bg-accent text-white font-medium text-xl rounded-[10px] w-full max-w-100 h-16 mt-10 self-center cursor-pointer"
            disabled={isSubmitting} onClick={() => void goToNextStep()}
            >
              Next
            </button>
        </div>
      )}

      {step === 6 && (
        <div className="flex flex-col items-center">
            <h1 className="font-bold text-[32px] text-center">Its all sets, start to manage your store now</h1>
            <button
            type="button"
            className="bg-accent text-white font-medium text-xl rounded-[10px] w-full max-w-100 h-16 mt-12 cursor-pointer"
            onClick={finish}
            >
              Finish
            </button>
        </div>
      )}

    </div>
    
  )
}

export default StoreCreation