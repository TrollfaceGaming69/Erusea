import { ArrowLeft, Banknote, CreditCard, TriangleAlert } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useInventory } from "../context/InventoryContext";
import { ApiError, createTransaction } from "../lib/api";
import type { ConfirmationReceipt } from "./Confirmation";

export type PaymentOrder = {
  code: string;
  items: {
    productId: number;
    name: string;
    price: number;
    quantity: number;
  }[];
};

type PaymentMethod = "cash" | "debit";

type PaymentErrors = {
  cash?: string;
  cardNumber?: string;
  cardHolder?: string;
  validPeriod?: string;
  cvc?: string;
};

// PPN is added on top of the item subtotal.
const TAX_PERCENT = 11;

const formatPrice = (price: number) => `Rp ${price.toLocaleString("id-ID")}`;

const randomCharacters = (characters: string, length: number) =>
  Array.from(
    { length },
    () => characters[Math.floor(Math.random() * characters.length)]
  ).join("");

// Three random capital letters followed by three random digits, e.g. "JKW027".
const createTransactionCode = () =>
  randomCharacters("ABCDEFGHIJKLMNOPQRSTUVWXYZ", 3) +
  randomCharacters("0123456789", 3);

const digitsOnly = (value: string) => value.replace(/\D/g, "");

const roundUpTo = (value: number, step: number) =>
  Math.ceil(value / step) * step;

// Quick cash amounts: the next Rp 50.000 and Rp 100.000 above the total.
const getCashSuggestions = (total: number) => {
  const first = roundUpTo(total + 1, 50000);
  const second = roundUpTo(total + 1, 100000);
  return second > first ? [first, second] : [first, first + 50000];
};

const formatCardNumber = (value: string) =>
  digitsOnly(value)
    .slice(0, 16)
    .replace(/(\d{4})(?=\d)/g, "$1 ");

const formatValidPeriod = (value: string) => {
  const digits = digitsOnly(value).slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
};

const isExpired = (month: number, shortYear: number) => {
  const now = new Date();
  const year = 2000 + shortYear;
  return (
    year < now.getFullYear() ||
    (year === now.getFullYear() && month < now.getMonth() + 1)
  );
};

const paymentMethods = [
  {
    id: "cash" as const,
    label: "Cash",
    Icon: Banknote,
    selectedClass: "bg-secgreen border-primarygreen text-primarygreen",
  },
  {
    id: "debit" as const,
    label: "Debit",
    Icon: CreditCard,
    selectedClass: "bg-secaccent border-accent text-accent",
  },
];

const Payment = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { applySale } = useInventory();
  const order = (location.state as { order?: PaymentOrder } | null)?.order;
  const [orderCode, setOrderCode] = useState(() => order?.code ?? "");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [cashInput, setCashInput] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [cardHolder, setCardHolder] = useState("");
  const [validPeriod, setValidPeriod] = useState("");
  const [cvc, setCvc] = useState("");
  const [errors, setErrors] = useState<PaymentErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  if (sessionStorage.getItem("role") !== "user") {
    return <Navigate to="/transaction-history" replace />;
  }

  if (!order || order.items.length === 0) {
    return <Navigate to="/transactions" replace />;
  }

  const subtotal = order.items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  const tax = Math.round((subtotal * TAX_PERCENT) / 100);
  const total = subtotal + tax;
  const cashReceived = cashInput ? Number(cashInput) : null;
  const change =
    cashReceived !== null ? Math.max(cashReceived - total, 0) : 0;
  const quickAmounts = [
    { label: "Exact Money", amount: total },
    ...getCashSuggestions(total).map((amount) => ({
      label: formatPrice(amount),
      amount,
    })),
  ];
  const selectedMethod =
    paymentMethods.find((option) => option.id === method) ?? paymentMethods[0];
  const itemCount = order.items.length;

  const clearError = (field: keyof PaymentErrors) => {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const setCash = (value: string) => {
    const digits = digitsOnly(value).slice(0, 12);
    setCashInput(digits ? String(Number(digits)) : "");
    clearError("cash");
  };

  const validate = (): PaymentErrors => {
    if (method === "cash") {
      if (cashReceived === null) {
        return { cash: "Please enter the cash received" };
      }
      if (cashReceived < total) {
        return { cash: "Cash received is less than the total bill" };
      }
      return {};
    }

    const newErrors: PaymentErrors = {};
    if (digitsOnly(cardNumber).length !== 16) {
      newErrors.cardNumber = "Card number must be 16 digits";
    }
    if (!cardHolder.trim()) {
      newErrors.cardHolder = "Card holder name is required";
    } else if (!/^[a-zA-Z\s]+$/.test(cardHolder.trim())) {
      newErrors.cardHolder = "Name must consist of characters only";
    }
    const [month, shortYear] = validPeriod.split("/").map(Number);
    if (!/^\d{2}\/\d{2}$/.test(validPeriod) || month < 1 || month > 12) {
      newErrors.validPeriod = "Enter the valid period as MM/YY";
    } else if (isExpired(month, shortYear)) {
      newErrors.validPeriod = "This card has expired";
    }
    if (!/^\d{3}$/.test(cvc)) {
      newErrors.cvc = "CVC / CVV must be 3 digits";
    }
    return newErrors;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const newErrors = validate();
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      // Card details are never sent to the server.
      const saved = await createTransaction({
        transaction_code: orderCode,
        payment_method: method,
        items: order.items.map((item) => ({
          id_product: item.productId,
          quantity: item.quantity,
        })),
        total,
      });

      applySale(
        order.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        }))
      );

      const receipt: ConfirmationReceipt = {
        code: saved.code,
        paidAt: saved.transaction_date,
        method: saved.payment_method,
        items: (saved.items ?? []).map((item, index) => ({
          productId: order.items[index]?.productId ?? index,
          name: item.name,
          price: item.unit_price,
          quantity: item.quantity,
        })),
        subtotal: saved.subtotal,
        taxPercent: TAX_PERCENT,
        tax: saved.tax,
        total: saved.total,
      };
      // Replace the payment entry so the browser back button can't reopen it.
      navigate(`/confirmation?code=${saved.code}`, {
        replace: true,
        state: { receipt },
      });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 422) {
          const firstFieldError = Object.values(error.fieldErrors)[0];
          setSubmitError(firstFieldError ?? error.message);
        } else if (error.status === 409 && error.body.code_taken) {
          const nextCode = createTransactionCode();
          setOrderCode(nextCode);
          setSubmitError(
            `This order code was already used, so it changed to ${nextCode}. Press Pay Now again.`
          );
        } else if (error.status === 409) {
          setSubmitError("Prices have changed. Go back to review the order.");
        } else {
          setSubmitError(error.message);
        }
      } else {
        setSubmitError("Something went wrong. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputBorder = (field: keyof PaymentErrors) =>
    errors[field] ? "border-warning" : "border-stroke";

  return (
    <div className="h-fit w-full">
      <h1 className="sr-only">Payment</h1>

      <Link
        to="/transactions"
        state={{
          orderCode,
          orderItems: order.items.map(({ productId, quantity }) => ({
            productId,
            quantity,
          })),
        }}
        aria-label="Back to transaction"
        className="block w-fit cursor-pointer text-textsecondary mb-6"
      >
        <ArrowLeft size={52} />
      </Link>

      <div className="flex flex-col laptop:flex-row items-start gap-12 laptop:gap-20">
        <section
          aria-labelledby="order-code"
          className="flex w-full flex-col rounded-2xl bg-containerbg px-5 pt-5 laptop:w-[38%] laptop:max-w-167.5 laptop:shrink-0 laptop:min-h-300"
        >
          <div className="px-2.5">
            <p className="text-lg">Order</p>
            <div className="flex items-center justify-between gap-4">
              <h2 id="order-code" className="text-[32px] font-medium">
                {orderCode}
              </h2>
              <span className="rounded-full bg-alert/20 px-7 py-1.5 text-lg text-alert">
                Pending
              </span>
            </div>
            <p className="mt-1 text-sm text-textsecondary">
              {itemCount} {itemCount === 1 ? "Item" : "Items"}
            </p>
          </div>

          <div className="mt-15 grid grid-cols-[minmax(0,1fr)_minmax(3.5rem,15%)_minmax(7rem,22%)] gap-4 border-b border-stroke px-3 pb-1.5 text-xs text-textsecondary">
            <span>Item</span>
            <span>Qty</span>
            <span className="text-right">Price</span>
          </div>

          <ul className="mt-5 mb-10 flex flex-col gap-3">
            {order.items.map((item) => (
              <li
                key={item.productId}
                className="grid grid-cols-[minmax(0,1fr)_minmax(3.5rem,15%)_minmax(7rem,22%)] items-center gap-4 rounded-md bg-secaccent px-3 py-3.5"
              >
                <span className="text-sm">{item.name}</span>
                <span className="text-sm text-accent">x{item.quantity}</span>
                <span className="text-right font-medium text-accent">
                  {formatPrice(item.price * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-auto flex items-center justify-between border-t border-stroke px-12 py-6">
            <div>
              <p>Total Bill</p>
              <p className="text-xs text-textsecondary">
                Incl. PPN {TAX_PERCENT}%
              </p>
            </div>
            <p className="text-2xl font-bold text-accent">
              {formatPrice(total)}
            </p>
          </div>
        </section>

        <form
          noValidate
          onSubmit={handleSubmit}
          aria-labelledby="payment-method-title"
          className="w-full min-w-0 rounded-2xl bg-containerbg px-6.5 pt-5 pb-6 laptop:flex-1"
        >
          <h2 id="payment-method-title" className="text-[32px]">
            Payment Method
          </h2>

          <div className="mt-12 grid grid-cols-2 gap-13">
            {paymentMethods.map(({ id, label, Icon, selectedClass }) => {
              const isSelected = method === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    setMethod(id);
                    setErrors({});
                  }}
                  className={`flex flex-col items-center justify-center gap-3 rounded-lg border py-5 cursor-pointer ${
                    isSelected
                      ? selectedClass
                      : "border-textsecondary text-textprimary"
                  }`}
                >
                  <Icon
                    size={40}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className={isSelected ? undefined : "text-textsecondary"}
                  />
                  <span className="text-xl">{label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-20 flex items-center justify-between">
            <h3 className="text-xl">Payment Details</h3>
            <span
              className={`flex items-center gap-2 rounded-full px-5 py-2 text-sm ${
                method === "cash"
                  ? "bg-secgreen text-primarygreen"
                  : "bg-secaccent text-accent"
              }`}
            >
              <selectedMethod.Icon size={20} aria-hidden="true" />
              {selectedMethod.label}
            </span>
          </div>

          <p className="mt-7 text-sm text-textsecondary">Total Bill</p>
          <p className="mt-2 text-4xl font-bold">
            <span className="sr-only">Total bill: </span>
            <data value={total}>{formatPrice(total)}</data>
          </p>

          {method === "cash" ? (
            <>
              <div className="mt-12 border-t border-stroke pt-10">
                <label htmlFor="cash-received">Cash Received</label>
                <input
                  id="cash-received"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={cashReceived !== null ? formatPrice(cashReceived) : ""}
                  onChange={(e) => setCash(e.target.value)}
                  className={`mt-6 h-20 w-full rounded-lg border px-4 text-2xl ${
                    errors.cash ? "border-warning" : "border-textsecondary"
                  }`}
                />
                {errors.cash && (
                  <p className="mt-2 text-sm text-warning">{errors.cash}</p>
                )}

                <div className="mt-5 flex flex-wrap gap-2">
                  {quickAmounts.map(({ label, amount }) => {
                    const isSelected = cashReceived === amount;
                    return (
                      <button
                        key={label}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setCash(String(amount))}
                        className={`rounded-md px-3 py-2.5 text-sm cursor-pointer ${
                          isSelected
                            ? "bg-secaccent text-accent"
                            : "text-textprimary hover:text-accent"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-16 flex items-center justify-between rounded-lg border border-stroke px-5 py-6">
                <p className="text-xl">Change</p>
                <p className="text-[32px] font-bold text-accent">
                  <span className="sr-only">Change: </span>
                  {formatPrice(change)}
                </p>
              </div>

              <div className="mt-18 flex items-center gap-3 rounded-lg bg-alertfill px-4 py-5 text-lg text-alert">
                <TriangleAlert size={20} aria-hidden="true" />
                <p>Recheck all before continuing</p>
              </div>
            </>
          ) : (
            <div className="mt-9 flex flex-col gap-7.5">
              <div className="flex flex-col gap-3">
                <label htmlFor="card-number">Card Number</label>
                <div
                  className={`flex h-15 items-center gap-3 rounded-lg border px-4 focus-within:border-accent ${inputBorder(
                    "cardNumber"
                  )}`}
                >
                  <CreditCard
                    size={24}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className="shrink-0 text-textsecondary"
                  />
                  <input
                    id="card-number"
                    type="text"
                    inputMode="numeric"
                    autoComplete="cc-number"
                    placeholder="0000 0000 0000 0000"
                    value={cardNumber}
                    onChange={(e) => {
                      setCardNumber(formatCardNumber(e.target.value));
                      clearError("cardNumber");
                    }}
                    className="w-full bg-transparent outline-none placeholder:text-textsecondary"
                  />
                </div>
                {errors.cardNumber && (
                  <p className="text-sm text-warning">{errors.cardNumber}</p>
                )}
              </div>

              <div className="flex flex-col gap-3">
                <label htmlFor="card-holder">Card Holder Name</label>
                <input
                  id="card-holder"
                  type="text"
                  autoComplete="cc-name"
                  placeholder="Name"
                  value={cardHolder}
                  onChange={(e) => {
                    setCardHolder(e.target.value);
                    clearError("cardHolder");
                  }}
                  className={`h-15 rounded-lg border px-4 text-sm placeholder:text-textsecondary ${inputBorder(
                    "cardHolder"
                  )}`}
                />
                {errors.cardHolder && (
                  <p className="text-sm text-warning">{errors.cardHolder}</p>
                )}
              </div>

              <div className="mx-auto grid w-full max-w-182 grid-cols-2 gap-10">
                <div className="flex flex-col gap-3">
                  <label htmlFor="valid-period">Valid Period</label>
                  <input
                    id="valid-period"
                    type="text"
                    inputMode="numeric"
                    autoComplete="cc-exp"
                    placeholder="MM/YY"
                    value={validPeriod}
                    onChange={(e) => {
                      setValidPeriod(formatValidPeriod(e.target.value));
                      clearError("validPeriod");
                    }}
                    className={`h-15 rounded-lg border px-4 text-center text-sm placeholder:text-textsecondary ${inputBorder(
                      "validPeriod"
                    )}`}
                  />
                  {errors.validPeriod && (
                    <p className="text-sm text-warning">{errors.validPeriod}</p>
                  )}
                </div>

                <div className="flex flex-col gap-3">
                  <label htmlFor="card-cvc">CVC / CVV</label>
                  <input
                    id="card-cvc"
                    type="password"
                    inputMode="numeric"
                    autoComplete="cc-csc"
                    placeholder="•••"
                    value={cvc}
                    onChange={(e) => {
                      setCvc(digitsOnly(e.target.value).slice(0, 3));
                      clearError("cvc");
                    }}
                    className={`h-15 rounded-lg border px-4 text-center text-sm placeholder:text-textsecondary ${inputBorder(
                      "cvc"
                    )}`}
                  />
                  {errors.cvc && (
                    <p className="text-sm text-warning">{errors.cvc}</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              className="mt-8 flex items-center gap-3 rounded-lg bg-alertfill px-4 py-5 text-lg text-alert"
            >
              <TriangleAlert
                size={20}
                aria-hidden="true"
                className="shrink-0"
              />
              <p>{submitError}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className={`h-16 w-full rounded-lg bg-accent text-xl text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
              submitError ? "mt-6" : method === "cash" ? "mt-18" : "mt-7"
            }`}
          >
            {isSubmitting ? "Processing…" : "Pay Now"}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Payment;