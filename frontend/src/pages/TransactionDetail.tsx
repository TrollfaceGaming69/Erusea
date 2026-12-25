import {
  ArrowLeft,
  Calendar,
  CircleUserRound,
  Download,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import ConfirmDelete from "../components/overlays/ConfirmDelete";
import InventoryImage from "../components/InventoryImage";
import { useAccount } from "../context/AccountContext";
import {
  ApiError,
  deleteTransaction,
  fetchTransaction,
  type ApiTransaction,
} from "../lib/api";
import { methodMeta } from "../lib/transactions";

const formatPrice = (price: number) => `Rp ${price.toLocaleString("id-ID")}`;

// e.g. "2025-11-18T10:30:00.000000Z" -> "18 November, 2025"
const formatLongDate = (isoDate: string) => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  const day = date.getDate();
  const monthName = date.toLocaleDateString("en-GB", { month: "long" });
  const year = date.getFullYear();
  return `${day} ${monthName}, ${year}`;
};

const TransactionDetailSkeleton = () => (
  <div aria-busy="true" className="mt-5 h-fit w-full animate-pulse">
    <p className="sr-only" role="status">
      Loading transaction details
    </p>
    <div className="h-13 w-13 rounded bg-bg" />
    <div className="mt-10 flex flex-col gap-6 tablet:flex-row tablet:items-center tablet:gap-16">
      <div className="flex flex-col gap-3">
        <div className="h-7 w-40 rounded bg-bg" />
        <div className="h-4 w-36 rounded bg-bg" />
        <div className="mt-2 h-4 w-28 rounded bg-bg" />
      </div>
      <div className="flex gap-4">
        <div className="h-10 w-32 rounded-lg bg-bg" />
        <div className="h-10 w-32 rounded-lg bg-bg" />
      </div>
    </div>
    <div className="mt-12 flex flex-col gap-3">
      {Array.from({ length: 3 }, (_, index) => (
        <div
          key={index}
          className="h-20 w-full rounded-xl border border-stroke bg-containerbg px-5 py-4"
        >
          <div className="h-full w-full rounded bg-bg" />
        </div>
      ))}
    </div>
  </div>
);

const TransactionDetail = () => {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const { role, permissions } = useAccount();
  const originalDocumentTitle = useRef(document.title);

  const [transaction, setTransaction] = useState<ApiTransaction | null>(null);
  const [isLoading, setIsLoading] = useState(Boolean(id));
  const [isNotFound, setIsNotFound] = useState(!id);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const canDelete =
    role === "admin" || permissions.includes("Manage Transaction");

  // Set a useful document title for printing and restore it when leaving.
  useEffect(() => {
    if (id) {
      document.title = `Transaction ${id}`;
    }

    return () => {
      document.title = originalDocumentTitle.current;
    };
  }, [id]);

  useEffect(() => {
    if (!id) {
      setIsLoading(false);
      setIsNotFound(true);
      setLoadError(null);
      return;
    }

    let isCurrent = true;
    setIsLoading(true);
    setIsNotFound(false);
    setLoadError(null);

    fetchTransaction(id)
      .then((data) => {
        if (!isCurrent) return;
        setTransaction(data);
      })
      .catch((error: unknown) => {
        if (!isCurrent) return;
        if (error instanceof ApiError && error.status === 404) {
          setIsNotFound(true);
        } else {
          setLoadError(
            error instanceof ApiError
              ? error.message
              : "Couldn't load transaction details. Please try again."
          );
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [id, reloadKey]);

  const handleDelete = async () => {
    if (!id || isDeleting) return;

    setIsDeleting(true);
    setDeleteError(null);

    try {
      await deleteTransaction(id);
      navigate("/transaction-history", { replace: true });
    } catch (error: unknown) {
      setDeleteError(
        error instanceof ApiError
          ? error.message
          : "Couldn't delete transaction. Please try again."
      );
      setIsDeleting(false);
    }
  };

  if (isLoading) {
    return <TransactionDetailSkeleton />;
  }

  if (loadError) {
    return (
      <div className="mt-5 h-fit w-full">
        <Link
          to="/transaction-history"
          aria-label="Back to transaction history"
          className="block w-fit cursor-pointer text-textsecondary print:hidden"
        >
          <ArrowLeft size={52} />
        </Link>
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-xl bg-secwarning px-4 py-3 my-6"
        >
          <p className="text-warning text-sm">{loadError}</p>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="shrink-0 rounded-md bg-warning px-4 py-1.5 text-sm text-white cursor-pointer"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (isNotFound || !transaction) {
    return (
      <div className="mt-5 h-fit w-full">
        <Link
          to="/transaction-history"
          aria-label="Back to transaction history"
          className="block w-fit cursor-pointer text-textsecondary print:hidden"
        >
          <ArrowLeft size={52} />
        </Link>
        <p className="mt-16 text-center text-sm text-textsecondary">
          Transaction not found.
        </p>
      </div>
    );
  }

  const { label: methodLabel, Icon: MethodIcon, badgeClass } =
    methodMeta[transaction.payment_method];
  const items = transaction.items ?? [];

  return (
    <div className="mt-5 h-fit w-full">
      <Link
        to="/transaction-history"
        aria-label="Back to transaction history"
        className="block w-fit cursor-pointer text-textsecondary print:hidden"
      >
        <ArrowLeft size={52} />
      </Link>

      <div className="mt-10 flex flex-col gap-6 tablet:flex-row tablet:items-center tablet:gap-16 laptop:gap-24">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold text-textprimary">
              {transaction.code}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1 text-xs font-medium ${badgeClass}`}
            >
              <MethodIcon size={14} aria-hidden="true" />
              <span>{methodLabel}</span>
            </span>
          </div>

          <p className="mt-2 flex items-center gap-2 text-sm text-textsecondary">
            <Calendar size={16} aria-hidden="true" />
            <span>{formatLongDate(transaction.transaction_date)}</span>
          </p>

          <div className="mt-4">
            <p className="text-xs text-textsecondary">Cashier</p>
            <p className="mt-1.5 flex items-center gap-2 text-sm font-medium text-textprimary">
              <CircleUserRound size={18} aria-hidden="true" />
              <span>{transaction.cashier_name}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white cursor-pointer"
          >
            <Download size={16} aria-hidden="true" />
            <span>Download PDF</span>
          </button>

          {canDelete && (
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setIsConfirmDeleteOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-secwarning px-5 py-2.5 text-sm font-medium text-warning cursor-pointer print:hidden"
            >
              <Trash2 size={16} aria-hidden="true" />
              <span>Delete History</span>
            </button>
          )}
        </div>
      </div>

      <section aria-label="Transaction items" className="mt-12">
        <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,0.7fr)_auto] items-center gap-4 border-b border-stroke px-5 pb-3 text-sm text-textsecondary tablet:grid">
          <span className="pl-18">Item Details</span>
          <span>Individual Price</span>
          <span>Qty</span>
          <span className="min-w-24 text-right">Total</span>
        </div>

        <div className="mt-4 flex flex-col gap-3">
          {items.map((item, index) => (
            <div
              key={`${item.name}-${index}`}
              className="grid grid-cols-1 items-center gap-4 rounded-xl border border-stroke bg-containerbg px-5 py-4 tablet:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,0.7fr)_auto]"
            >
              <div className="flex min-w-0 items-center gap-4">
                <InventoryImage
                  src={item.img_url ?? ""}
                  alt={item.name}
                  width={56}
                  height={48}
                  fit="contain"
                  iconSize={22}
                  className="h-12 w-14 shrink-0 rounded-lg"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-textprimary">
                    {item.name}
                  </p>
                  <p className="mt-0.5 text-xs text-textsecondary">
                    {item.unit}
                  </p>
                </div>
              </div>

              <p className="text-sm font-medium text-textprimary tabular-nums">
                {formatPrice(item.unit_price)}
              </p>

              <p className="text-sm font-medium text-accent tabular-nums">
                x{item.quantity}
              </p>

              <p className="min-w-24 text-right text-sm font-semibold text-accent tabular-nums">
                {formatPrice(item.subtotal)}
              </p>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-10 w-full max-w-md border-t border-stroke pt-6">
        <dl className="flex flex-col gap-3 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-textsecondary">Subtotal</dt>
            <dd className="font-medium text-textprimary tabular-nums">
              {formatPrice(transaction.subtotal)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-textsecondary">Tax (PPN 11%)</dt>
            <dd className="font-medium text-textprimary tabular-nums">
              {formatPrice(transaction.tax)}
            </dd>
          </div>
        </dl>

        <div className="mt-4 flex items-center justify-between border-t border-stroke pt-4">
          <span className="text-base font-bold text-textprimary">
            Total Bill
          </span>
          <span className="text-2xl font-bold text-accent tabular-nums">
            {formatPrice(transaction.total)}
          </span>
        </div>
      </div>

      {canDelete && isConfirmDeleteOpen && (
        <ConfirmDelete
          title="Delete transaction?"
          message={`"${transaction.code}" will be deleted from the history. Stock is not restored. This can't be undone.`}
          isDeleting={isDeleting}
          error={deleteError}
          onCancel={() => {
            setIsConfirmDeleteOpen(false);
            setDeleteError(null);
          }}
          onConfirm={() => void handleDelete()}
        />
      )}
    </div>
  );
};

export default TransactionDetail;