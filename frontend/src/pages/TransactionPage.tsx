import {
  ArrowLeft,
  ArrowRight,
  Download,
  Search,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  ApiError,
  fetchTransactions,
  type ApiTransaction,
  type ApiTransactionPage,
} from "../lib/api";
import { methodMeta, type TransactionMethod } from "../lib/transactions";

type DateFilter = "day" | "week" | "month";

const ITEMS_PER_PAGE = 6;

const formatPrice = (price: number) =>
  `Rp ${price.toLocaleString("id-ID", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const toLocalIsoDate = (isoDate: string) => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate.slice(0, 10);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const toLocalIsoTime = (isoDate: string) => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
};

const escapeCsvValue = (value: string | number) =>
  `"${String(value).replace(/"/g, '""')}"`;

const methodOptions: TransactionMethod[] = ["cash", "debit"];

const dateOptions: { value: DateFilter; label: string }[] = [
  { value: "day", label: "This day" },
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
];

const getPaginationItems = (
  currentPage: number,
  totalPages: number
): (number | "ellipsis-left" | "ellipsis-right")[] => {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  if (currentPage <= 2) {
    return [1, 2, 3, "ellipsis-right", totalPages];
  }

  if (currentPage >= totalPages - 1) {
    return [1, "ellipsis-left", totalPages - 2, totalPages - 1, totalPages];
  }

  return [
    1,
    "ellipsis-left",
    currentPage - 1,
    currentPage,
    currentPage + 1,
    "ellipsis-right",
    totalPages,
  ];
};

type FilterDropdownProps = {
  label: string;
  menuLabel: string;
  isActive: boolean;
  children: (close: () => void) => ReactNode;
};

const FilterDropdown = ({
  label,
  menuLabel,
  isActive,
  children,
}: FilterDropdownProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Native mouseenter/mouseleave only fire when entering or leaving this wrapper,
  // avoiding false closes when moving between the trigger button and menu items.
  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const open = () => setIsOpen(true);
    const close = () => setIsOpen(false);
    node.addEventListener("mouseenter", open);
    node.addEventListener("mouseleave", close);
    return () => {
      node.removeEventListener("mouseenter", open);
      node.removeEventListener("mouseleave", close);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`rounded-lg px-4 py-1.5 text-sm font-medium cursor-pointer transition-colors ${isActive
            ? "bg-accent text-white"
            : "text-textprimary hover:text-accent"
          }`}
      >
        {label}
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label={menuLabel}
          className="absolute right-0 top-full z-20 pt-2"
        >
          <div className="flex w-40 flex-col gap-1 rounded-xl border border-stroke bg-containerbg p-1.5 shadow-lg">
            {children(() => setIsOpen(false))}
          </div>
        </div>
      )}
    </div>
  );
};

// A pulsing placeholder in the shape of a transaction row, shown while loading.
const TransactionRowSkeleton = () => (
  <div
    aria-hidden="true"
    className="flex flex-col gap-4 rounded-xl border border-stroke bg-containerbg px-6 py-4 animate-pulse tablet:flex-row tablet:items-center tablet:justify-between"
  >
    <div className="flex flex-wrap items-center gap-6">
      <div className="h-4 w-18 rounded bg-bg" />
      <div className="h-4 w-24 rounded bg-bg" />
      <div className="h-4 w-30 rounded bg-bg" />
      <div className="h-6 w-24 rounded-full bg-bg" />
    </div>
    <div className="h-8 w-28 rounded-lg bg-bg" />
  </div>
);

const TransactionPage = () => {
  const navigate = useNavigate();
  const isEmployee = sessionStorage.getItem("role") === "user";
  const [transactions, setTransactions] = useState<ApiTransaction[]>([]);
  const [meta, setMeta] = useState<ApiTransactionPage["meta"]>({
    current_page: 1,
    last_page: 1,
    per_page: ITEMS_PER_PAGE,
    total: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedMethod, setSelectedMethod] =
    useState<TransactionMethod | null>(null);
  const [selectedDateRange, setSelectedDateRange] = useState<DateFilter | null>(
    null
  );
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    let isCurrent = true;
    setIsLoading(true);
    setLoadError(null);

    fetchTransactions({
      search: debouncedSearch || undefined,
      method: selectedMethod ?? undefined,
      range: selectedDateRange ?? undefined,
      page: currentPage,
    })
      .then((response) => {
        if (!isCurrent) return;
        setTransactions(response.data);
        setMeta(response.meta);
      })
      .catch((error: unknown) => {
        if (!isCurrent) return;
        setLoadError(
          error instanceof ApiError
            ? error.message
            : "Couldn't load transactions. Please try again."
        );
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [debouncedSearch, selectedMethod, selectedDateRange, currentPage, reloadKey]);

  const handleExportCsv = async () => {
    if (isExporting) return;

    setIsExporting(true);
    setExportError(null);

    try {
      const currentFilters = {
        search: debouncedSearch || undefined,
        method: selectedMethod ?? undefined,
        range: selectedDateRange ?? undefined,
      };

      const allTransactions: ApiTransaction[] = [];
      let page = 1;
      let lastPage = 1;

      // Fetch every matching page, with a maximum of 50 requests.
      while (page <= lastPage && page <= 50) {
        const response = await fetchTransactions({
          ...currentFilters,
          page,
        });

        allTransactions.push(...response.data);
        lastPage = response.meta.last_page;
        page += 1;
      }

      if (allTransactions.length === 0) {
        setExportError("There are no transactions to export.");
        return;
      }

      const csvRows: (string | number)[][] = [
        ["Code", "Date", "Time", "Method", "Cashier", "Subtotal", "Tax", "Total"],
        ...allTransactions.map((transaction) => [
          transaction.code,
          toLocalIsoDate(transaction.transaction_date),
          toLocalIsoTime(transaction.transaction_date),
          transaction.payment_method === "cash" ? "Cash" : "Debit",
          transaction.cashier_name,
          transaction.subtotal,
          transaction.tax,
          transaction.total,
        ]),
      ];

      const csvContent = csvRows
        .map((row) => row.map(escapeCsvValue).join(","))
        .join("\r\n");

      // Use the browser's local date for the downloaded filename.
      const today = new Date();
      const filenameDate = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, "0"),
        String(today.getDate()).padStart(2, "0"),
      ].join("-");

      const blob = new Blob(["\uFEFF", csvContent], {
        type: "text/csv;charset=utf-8;",
      });

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = objectUrl;
      link.download = `transactions-${filenameDate}.csv`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (error) {
      setExportError(
        error instanceof ApiError
          ? error.message
          : "Couldn't export transactions. Please try again."
      );
    } finally {
      setIsExporting(false);
    }
  };

  const totalCount = meta.total;
  const totalPages = Math.max(1, meta.last_page);
  const activePage = meta.current_page;
  const showStart =
    totalCount === 0 ? 0 : (activePage - 1) * ITEMS_PER_PAGE + 1;
  const showEnd =
    totalCount === 0 ? 0 : showStart + transactions.length - 1;
  const paginationItems = getPaginationItems(activePage, totalPages);

  const isAllActive = selectedMethod === null && selectedDateRange === null;

  const handleResetAll = () => {
    setSelectedMethod(null);
    setSelectedDateRange(null);
    setCurrentPage(1);
  };

  const handleSelectMethod = (method: TransactionMethod) => {
    setSelectedMethod(method);
    setCurrentPage(1);
  };

  const handleSelectDateRange = (range: DateFilter) => {
    setSelectedDateRange(range);
    setCurrentPage(1);
  };

  const activeDateLabel =
    dateOptions.find((option) => option.value === selectedDateRange)?.label ??
    "Date";

  return (
    <div className="mt-5 h-fit w-full">
      <div className="flex flex-col gap-4 tablet:flex-row tablet:items-center tablet:gap-16 laptop:gap-36">
        <div>
          <h1 className="text-[20px] font-semibold text-textprimary">
            Transaction History
          </h1>
          <p className="mt-1 text-sm text-textsecondary">
            View all of your transaction history here
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            disabled={isExporting}
            className="inline-flex items-center gap-2 rounded-lg bg-secaccent px-5 py-2.5 text-sm font-medium text-accent cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Download size={16} aria-hidden="true" />
            <span>{isExporting ? "Exporting…" : "Export CSV"}</span>
          </button>

          {isEmployee && (
            <button
              type="button"
              onClick={() => navigate("/transactions")}
              className="inline-flex items-center justify-center rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white cursor-pointer"
            >
              New Transaction
            </button>
          )}
        </div>
      </div>

      <div className="mt-8 flex flex-col gap-4 tablet:flex-row tablet:items-center tablet:justify-between tablet:gap-8">
        <div className="flex flex-1 items-center gap-2.5 rounded-xl border border-stroke bg-containerbg px-4 py-2.5 focus-within:border-accent">
          <Search
            size={16}
            aria-hidden="true"
            className="shrink-0 text-textsecondary"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="search transaction ID"
            aria-label="Search transaction ID"
            className="w-full bg-transparent text-sm text-textprimary outline-none placeholder:text-textsecondary"
          />
        </div>

        <div className="flex shrink-0 items-center gap-5">
          <button
            type="button"
            aria-pressed={isAllActive}
            onClick={handleResetAll}
            className={`rounded-lg px-5 py-1.5 text-sm font-medium cursor-pointer transition-colors ${isAllActive
                ? "bg-accent text-white"
                : "text-textprimary hover:text-accent"
              }`}
          >
            All
          </button>

          <FilterDropdown
            label={
              selectedMethod
                ? `Method: ${methodMeta[selectedMethod].label}`
                : "Method"
            }
            menuLabel="Filter by method"
            isActive={selectedMethod !== null}
          >
            {(close) =>
              methodOptions.map((method) => {
                const { label, Icon, menuIconClass } = methodMeta[method];
                const isSelected = selectedMethod === method;
                return (
                  <button
                    key={method}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      handleSelectMethod(method);
                      close();
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm cursor-pointer transition-colors ${isSelected
                        ? "bg-secaccent font-medium text-accent"
                        : "text-textprimary hover:bg-bg"
                      }`}
                  >
                    <Icon
                      size={15}
                      aria-hidden="true"
                      className={menuIconClass}
                    />
                    <span>{label}</span>
                  </button>
                );
              })
            }
          </FilterDropdown>

          <FilterDropdown
            label={selectedDateRange ? activeDateLabel : "Date"}
            menuLabel="Filter by date"
            isActive={selectedDateRange !== null}
          >
            {(close) =>
              dateOptions.map((option) => {
                const isSelected = selectedDateRange === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      handleSelectDateRange(option.value);
                      close();
                    }}
                    className={`w-full rounded-lg px-3 py-2 text-left text-sm cursor-pointer transition-colors ${isSelected
                        ? "bg-secaccent font-medium text-accent"
                        : "text-textprimary hover:bg-bg"
                      }`}
                  >
                    {option.label}
                  </button>
                );
              })
            }
          </FilterDropdown>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-xl bg-secwarning px-4 py-3 my-4"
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
      )}

      {exportError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-xl bg-secwarning px-4 py-3 my-4"
        >
          <p className="text-warning text-sm">{exportError}</p>
        </div>
      )}

      <section
        aria-label="Transactions list"
        aria-busy={isLoading}
        className="mt-6 flex flex-col gap-3"
      >
        {isLoading && !loadError ? (
          <>
            <p className="sr-only" role="status">
              Loading transactions
            </p>
            {Array.from({ length: ITEMS_PER_PAGE }, (_, index) => (
              <TransactionRowSkeleton key={index} />
            ))}
          </>
        ) : loadError ? null : transactions.length === 0 ? (
          <div className="rounded-xl border border-stroke bg-containerbg px-6 py-12 text-center text-sm text-textsecondary">
            No transactions match your current filter.
          </div>
        ) : (
          transactions.map((tx) => {
            const { label, Icon, badgeClass } = methodMeta[tx.payment_method];
            return (
              <div
                key={tx.code}
                className="flex flex-col gap-4 rounded-xl border border-stroke bg-containerbg px-6 py-4 tablet:flex-row tablet:items-center tablet:justify-between"
              >
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-textprimary">
                  <span className="min-w-18 font-medium">{tx.code}</span>
                  <span aria-hidden="true" className="text-textprimary">
                    •
                  </span>
                  <span className="min-w-24 tabular-nums">
                    {toLocalIsoDate(tx.transaction_date)}
                  </span>
                  <span aria-hidden="true" className="text-textprimary">
                    •
                  </span>
                  <span className="min-w-30 font-semibold tabular-nums">
                    {formatPrice(tx.total)}
                  </span>
                  <span aria-hidden="true" className="text-textprimary">
                    •
                  </span>
                  <span
                    className={`inline-flex min-w-24 items-center justify-center gap-1.5 rounded-full px-4 py-1 text-xs font-medium ${badgeClass}`}
                  >
                    <Icon size={14} aria-hidden="true" />
                    <span>{label}</span>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => navigate(`/transaction-detail/${tx.code}`)}
                  className="w-fit rounded-lg bg-secaccent px-5 py-2 text-xs font-medium text-accent cursor-pointer"
                >
                  View Details
                </button>
              </div>
            );
          })
        )}
      </section>

      <div className="mt-8 flex flex-col items-start justify-between gap-4 tablet:flex-row tablet:items-center">
        <p className="text-sm text-textprimary">
          {totalCount === 0 ? (
            "Show 0 transactions"
          ) : (
            <>
              Show <span className="font-semibold">{showStart}</span> through{" "}
              <span className="font-semibold">{showEnd}</span> transactions from{" "}
              <span className="font-semibold text-accent">{totalCount}</span>{" "}
              transactions.
            </>
          )}
        </p>

        <nav aria-label="Pagination" className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Previous page"
            disabled={activePage <= 1 || isLoading}
            onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
            className="flex size-9 items-center justify-center rounded-lg border border-stroke bg-containerbg text-textprimary cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowLeft size={16} aria-hidden="true" />
          </button>

          {paginationItems.map((item) =>
            typeof item === "string" ? (
              <span
                key={item}
                aria-hidden="true"
                className="px-1.5 text-sm text-textsecondary select-none"
              >
                ....
              </span>
            ) : (
              <button
                key={item}
                type="button"
                aria-label={`Page ${item}`}
                aria-current={item === activePage ? "page" : undefined}
                disabled={isLoading}
                onClick={() => setCurrentPage(item)}
                className={`flex size-9 items-center justify-center rounded-lg text-sm font-medium cursor-pointer transition-colors disabled:cursor-not-allowed ${item === activePage
                    ? "bg-accent text-white"
                    : "border border-stroke bg-containerbg text-textprimary hover:border-accent hover:text-accent"
                  }`}
              >
                {item}
              </button>
            )
          )}

          <button
            type="button"
            aria-label="Next page"
            disabled={activePage >= totalPages || isLoading}
            onClick={() =>
              setCurrentPage((page) => Math.min(totalPages, page + 1))
            }
            className="flex size-9 items-center justify-center rounded-lg border border-stroke bg-containerbg text-textprimary cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </nav>
      </div>
    </div>
  );
};

export default TransactionPage;