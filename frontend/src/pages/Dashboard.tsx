import { ArrowRight, CircleUserRound, FileWarningIcon, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import InventoryImage from "../components/InventoryImage";
import { useInventory, type ProductItem } from "../context/InventoryContext";
import { fetchEmployees, fetchTransactionSummary, type ApiEmployee, type ApiTransactionSummary } from "../lib/api";
import { methodMeta } from "../lib/transactions";

// Same threshold as the Category page's "Almost out of stock" group
const LOW_STOCK_LIMIT = 5;

const ProductThumbnail = ({ product }: { product: ProductItem }) => (
  <InventoryImage
    src={product.image}
    alt=""
    width={40}
    height={40}
    iconSize={20}
    className="w-10 h-10 rounded shrink-0"
  />
);

const Dashboard = () => {
  const navigate = useNavigate();
  const isAdmin = sessionStorage.getItem("role") !== "user";
  const { products } = useInventory();
  const [activeEmployees, setActiveEmployees] = useState<ApiEmployee[]>([]);
  const [salesSummary, setSalesSummary] = useState<ApiTransactionSummary | null>(null);
  const [isSummaryLoading, setIsSummaryLoading] = useState(true);

  const outOfStock = products.filter((product) => product.stock === 0);
  const almostOutOfStock = products.filter(
    (product) => product.stock > 0 && product.stock <= LOW_STOCK_LIMIT
  );
  const todayTotal = salesSummary?.today_total ?? 0;
  const todayCount = salesSummary?.today_count ?? 0;

  useEffect(() => {
    let isCurrent = true;

    fetchTransactionSummary()
      .then((summary) => {
        if (isCurrent) {
          setSalesSummary(summary);
        }
      })
      // Keep the empty states if the summary can't be loaded
      .catch(() => { })
      .finally(() => {
        if (isCurrent) {
          setIsSummaryLoading(false);
        }
      });

    return () => {
      isCurrent = false;
    };
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    let isCurrent = true;

    fetchEmployees()
      .then((employees) => {
        if (isCurrent) {
          setActiveEmployees(employees.filter((employee) => employee.status === "Active"));
        }
      })
      // The card keeps its empty state if the list can't be loaded
      .catch(() => { });

    return () => {
      isCurrent = false;
    };
  }, [isAdmin]);

  return (
    <div className="mt-10 h-fit w-full">
      <p className="text-textsecondary text-[16px] mb-3.5">
        manage transactions and view history
      </p>
      <div
        aria-labelledby="sales-summary-title"
        className="flex justify-between bg-secaccent rounded-xl px-4 pb-10 pt-4"
      >
        <div>
          <h2 id="sales-summary-title" className="font-medium text-xl">
            Today&apos;s Sale
          </h2>
          <p className="font-bold text-[36px] text-accent">
            <span className="sr-only">Total sales: </span>
            <data className={isSummaryLoading ? "animate-pulse" : undefined} value={todayTotal}>
              Rp {todayTotal.toLocaleString("id-ID")}
            </data>
          </p>
          <p className="text-textsecondary text-sm">
            {todayCount === 0
              ? "No sales recorded today yet."
              : `${todayCount} ${todayCount === 1 ? "sale" : "sales"} today`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate("/transaction-history")}
          className="flex gap-2 h-fit items-center cursor-pointer"
        >
          <p className="text-accent text-xl">View details</p>
          <ArrowRight aria-hidden="true" className="text-accent" />
        </button>
      </div>

      <button
        onClick={() => navigate(isAdmin ? "/inventory" : "/transactions")}
        className="bg-accent text-white font-medium text-xl rounded-[10px] px-10 py-4 my-12 cursor-pointer"
      >
        {isAdmin ? "Manage Inventory" : "Start a new transaction"}
      </button>

      <div className="flex items-start justify-start gap-5">
        <div className="flex flex-col gap-5 bg-containerbg p-6 rounded-xl border border-stroke">
          {outOfStock.length > 0 && (
            <div className="flex justify-between p-4 bg-secwarning rounded-xl gap-2">
              <TriangleAlert className="text-warning" />
              <p className="text-warning text-sm">
                Some items are out of stock, please restock immediately.
              </p>
            </div>
          )}

          <div className="flex flex-col gap-4">
            <div className="flex justify-between gap-10">
              <h1 className="text-[20px]">Out of stock</h1>
              <p className="text-warning bg-secwarning px-2.5 py-1 rounded-full">
                {outOfStock.length} items
              </p>
            </div>

            {outOfStock.length === 0 ? (
              <p className="text-textsecondary text-sm">No items are out of stock.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {outOfStock.map((product) => (
                  <div
                    key={product.id}
                    className="border-secwarning border rounded-xl flex justify-between p-3 items-center"
                  >
                    <div className="flex justify-between gap-2">
                      <ProductThumbnail product={product} />
                      <div>
                        <p className="text-[14px]">{product.name}</p>
                        <p className="text-textsecondary text-xs">
                          {product.unit}
                        </p>
                      </div>
                    </div>

                    <p className="text-warning bg-secwarning px-2.5 py-1 rounded-full text-xs">
                      Out of stock
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-5 bg-containerbg p-6 rounded-xl border border-stroke">
          {almostOutOfStock.length > 0 && (
            <div className="flex justify-between p-4 bg-alertfill rounded-xl gap-2">
              <FileWarningIcon className="text-alert" />
              <p className="text-alert text-sm">
                Some items are running low, please restock soon.
              </p>
            </div>
          )}

          <div className="flex flex-col gap-4">
            <div className="flex justify-between gap-10">
              <h1 className="text-[20px]">Almost Out of stock</h1>
              <p className="text-alert bg-alertfill px-2.5 py-1 rounded-full">
                {almostOutOfStock.length} items
              </p>
            </div>

            {almostOutOfStock.length === 0 ? (
              <p className="text-textsecondary text-sm">No items are running low.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {almostOutOfStock.map((product) => (
                  <div
                    key={product.id}
                    className="border-secwarning border rounded-xl flex justify-between p-3 items-center"
                  >
                    <div className="flex justify-between gap-2">
                      <ProductThumbnail product={product} />
                      <div>
                        <p className="text-[14px]">{product.name}</p>
                        <p className="text-textsecondary text-xs">
                          {product.unit}
                        </p>
                      </div>
                    </div>

                    <p className="text-alert bg-alertfill px-2.5 py-1 rounded-full text-xs">
                      {product.stock} left
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {isAdmin && (
          <div className="bg-containerbg p-6 rounded-xl border border-stroke">
            <div className="flex flex-col gap-4">
              <div className="flex justify-between items-center gap-50">
                <h1 className="text-[20px]">Active employees</h1>
                <p className="text-textsecondary text-sm">{activeEmployees.length} active</p>
              </div>

              {activeEmployees.length === 0 ? (
                <p className="text-textsecondary text-sm">No employees are active right now.</p>
              ) : (
                activeEmployees.map((employee) => (
                  <div
                    key={employee.id}
                    className="border-stroke border rounded-xl flex justify-between p-3 items-center"
                  >
                    <div className="flex justify-between gap-2 items-center">
                      <div className="p-1.5 rounded-full bg-secaccent">
                        <CircleUserRound className="text-accent" />
                      </div>

                      <div>
                        <p className="text-[14px]">{employee.name}</p>
                        <p className="text-textsecondary text-xs">{employee.role ?? "No role yet"}</p>
                      </div>
                    </div>

                    <p className="text-primarygreen px-2.5 py-1 rounded-full text-xs">
                      Active
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col bg-containerbg p-6 gap-10 shadow-[0_1px_3px_rgba(0,0,0,0.2)] rounded-xl mt-15.5">
        <div className="flex justify-between">
          <h1 className="text-[20px] font-medium">Recent transaction</h1>
          <button
            type="button"
            onClick={() => navigate("/transaction-history")}
            className="flex items-center gap-2 cursor-pointer"
          >
            <p className="text-accent text-xl">View all</p>
            <ArrowRight aria-hidden="true" className="text-accent" />
          </button>
        </div>

        {!salesSummary || salesSummary.recent.length === 0 ? (
          <p className="text-textsecondary text-[16px] text-center py-6">
            No transactions yet. Completed sales will appear here.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {salesSummary.recent.map((transaction) => {
              const method = methodMeta[transaction.payment_method];
              const MethodIcon = method.Icon;

              return (
                <button
                  key={transaction.code}
                  type="button"
                  onClick={() => navigate(`/transaction-detail/${encodeURIComponent(transaction.code)}`)}
                  className="rounded-xl border border-stroke px-4 py-3 flex justify-between items-center text-sm cursor-pointer"
                >
                  <div className="text-left">
                    <p className="font-medium">{transaction.code}</p>
                    <p className="text-textsecondary text-xs">
                      {new Date(transaction.transaction_date).toLocaleString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ${method.badgeClass}`}>
                      <MethodIcon aria-hidden="true" size={14} />
                      {method.label}
                    </span>
                    <span className="font-medium">
                      Rp {transaction.total.toLocaleString("id-ID")}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;