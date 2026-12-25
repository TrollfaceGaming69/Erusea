import {
  Banknote,
  Check,
  CircleCheck,
  CircleCheckBig,
  Copy,
  CreditCard,
} from "lucide-react"
import { useEffect, useState } from "react"
import { Link, Navigate, useLocation, useSearchParams } from "react-router-dom"
import { fetchTransaction, type ApiTransaction } from "../lib/api"

export type ConfirmationReceipt = {
  code: string
  paidAt: string
  method: "cash" | "debit"
  items: {
    productId: number
    name: string
    price: number
    quantity: number
  }[]
  subtotal: number
  taxPercent: number
  tax: number
  total: number
}

const TAX_PERCENT = 11

const toReceipt = (transaction: ApiTransaction): ConfirmationReceipt => ({
  code: transaction.code,
  paidAt: transaction.transaction_date,
  method: transaction.payment_method,
  // Saved items have no product ID, so their position keys the rows
  items: (transaction.items ?? []).map((item, index) => ({
    productId: index,
    name: item.name,
    price: item.unit_price,
    quantity: item.quantity,
  })),
  subtotal: transaction.subtotal,
  taxPercent: TAX_PERCENT,
  tax: transaction.tax,
  total: transaction.total,
})

const formatPrice = (price: number) => `Rp ${price.toLocaleString("id-ID")}`

// e.g. "27 December 2025, 14:20"
const formatPaidAt = (isoDate: string) => {
  const date = new Date(isoDate)
  const day = date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  })
  const time = date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  })
  return `${day}, ${time}`
}

const methodDisplay = {
  cash: { label: "Cash", Icon: Banknote, className: "text-primarygreen" },
  debit: { label: "Debit", Icon: CreditCard, className: "text-accent" },
}

const Confirmation = () => {
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const [isCopied, setIsCopied] = useState(false)
  const [loadedReceipt, setLoadedReceipt] = useState<ConfirmationReceipt | null>(null)
  const [hasLoadFailed, setHasLoadFailed] = useState(false)

  const stateReceipt = (location.state as { receipt?: ConfirmationReceipt } | null)
    ?.receipt
  const code = searchParams.get("code")

  // Without a receipt in router state, load the saved transaction instead
  useEffect(() => {
    if (stateReceipt || !code) return
    let isCurrent = true

    fetchTransaction(code)
      .then((transaction) => {
        if (isCurrent) setLoadedReceipt(toReceipt(transaction))
      })
      .catch(() => {
        if (isCurrent) setHasLoadFailed(true)
      })

    return () => {
      isCurrent = false
    }
  }, [stateReceipt, code])

  const receipt = stateReceipt ?? loadedReceipt
  if (!receipt) {
    if (code && !hasLoadFailed) {
      return <p className="py-20 text-center text-sm text-textsecondary">Loading receipt…</p>
    }
    return <Navigate to="/dashboard" replace />
  }

  const { label: methodLabel, Icon: MethodIcon, className: methodClass } =
    methodDisplay[receipt.method]

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(receipt.code)
      setIsCopied(true)
      setTimeout(() => setIsCopied(false), 2000)
    } catch {
      // Clipboard access can be blocked by the browser; the code stays visible.
    }
  }

  return (
    <div className="mx-auto w-full max-w-188.5 laptop:mt-35">
      <div className="flex flex-col bg-containerbg border border-stroke rounded-xl px-6.5 pt-7.5 pb-8 gap-10">
        <div className="flex flex-col items-center gap-5 text-center">
          <div className="rounded-full bg-secgreen p-4 text-primarygreen">
            <CircleCheckBig size={44} aria-hidden="true" />
          </div>
          <h1 className="font-medium text-[36px]">Transaction Successful</h1>
        </div>

        <p className="mx-auto max-w-150 text-center text-textsecondary text-[16px]">
          The struct will be printed by the EDC machine after the transaction has been confirmed
        </p>

        <div className="flex flex-col bg-bg rounded-xl px-5 pt-8 pb-4">
          <dl className="flex flex-col gap-6">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-textsecondary">Transaction Number</dt>
              <dd className="flex items-center gap-2 text-xl font-semibold">
                {receipt.code}
                <button
                  type="button"
                  onClick={copyCode}
                  aria-label="Copy transaction number"
                  className="text-accent cursor-pointer"
                >
                  {isCopied ? <Check size={20} /> : <Copy size={20} />}
                </button>
                <span aria-live="polite" className="sr-only">
                  {isCopied ? "Transaction number copied" : ""}
                </span>
              </dd>
            </div>

            <div className="flex items-center justify-between gap-4">
              <dt className="text-textsecondary">Time</dt>
              <dd>
                <time dateTime={receipt.paidAt}>
                  {formatPaidAt(receipt.paidAt)}
                </time>
              </dd>
            </div>

            <div className="flex items-center justify-between gap-4">
              <dt className="text-textsecondary">Payment Method</dt>
              <dd className={`flex items-center gap-2 ${methodClass}`}>
                <MethodIcon size={20} aria-hidden="true" />
                {methodLabel}
              </dd>
            </div>

            <div className="flex items-center justify-between gap-4">
              <dt className="text-textsecondary">Status</dt>
              <dd className="flex items-center gap-2 rounded-full bg-secgreen px-8 py-1.5 text-sm text-primarygreen">
                <CircleCheck size={16} aria-hidden="true" />
                Success
              </dd>
            </div>
          </dl>

          <div className="mt-6 border-t border-stroke pt-14">
            <h2 className="font-medium">Order Details</h2>
            <table className="mt-3 w-full table-fixed text-sm">
              <thead>
                <tr className="text-xs text-textsecondary">
                  <th scope="col" className="pb-2 text-left font-normal">
                    Item
                  </th>
                  <th scope="col" className="w-14 pb-2 text-center font-normal">
                    Qty
                  </th>
                  <th scope="col" className="w-28 pb-2 text-right font-normal">
                    Price
                  </th>
                  <th scope="col" className="w-28 pb-2 text-right font-normal">
                    Subtotal
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stroke/50">
                {receipt.items.map((item) => (
                  <tr key={item.productId}>
                    <td className="py-3.5 pr-4">{item.name}</td>
                    <td className="py-3.5 text-center text-textsecondary">
                      x{item.quantity}
                    </td>
                    <td className="py-3.5 text-right text-textsecondary">
                      {formatPrice(item.price)}
                    </td>
                    <td className="py-3.5 text-right font-semibold">
                      {formatPrice(item.price * item.quantity)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <dl className="flex flex-col gap-3.5 border-t border-stroke pt-8 pb-6 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-textsecondary">Subtotal</dt>
              <dd>{formatPrice(receipt.subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-textsecondary">
                Tax (PPN {receipt.taxPercent}%)
              </dt>
              <dd>{formatPrice(receipt.tax)}</dd>
            </div>
          </dl>

          <div className="flex items-center justify-between gap-4 border-t border-stroke pt-9 text-xl">
            <p className="font-medium">Total Payment</p>
            <p className="font-semibold text-accent">
              {formatPrice(receipt.total)}
            </p>
          </div>
        </div>

        <Link
          to="/dashboard"
          className="mx-5 flex h-15.5 items-center justify-center rounded-lg bg-accent text-xl text-white"
        >
          Continue to dashboard
        </Link>
      </div>
    </div>
  )
}

export default Confirmation