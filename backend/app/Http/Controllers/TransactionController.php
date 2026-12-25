<?php

namespace App\Http\Controllers;

use App\Enums\PaymentMethod;
use App\Http\Requests\StoreTransactionRequest;
use App\Http\Resources\TransactionResource;
use App\Models\Transaction;
use App\Models\User;
use Carbon\Carbon;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

/**
 * Read, delete and record sales for the logged-in store.
 * Every lookup is scoped to the current store so another store's sales are
 * never exposed.
 */
class TransactionController extends Controller
{
    /**
     * The JSON message returned when a sale code is not in the current store.
     */
    public const NOT_FOUND_MESSAGE = 'No transaction with this code in your store.';

    /**
     * List the store's sales with optional code, payment method and date filters.
     */
    public function index(Request $request): JsonResponse
    {
        $validator = Validator::make($request->query(), [
            'search' => ['bail', 'sometimes', 'nullable', 'string'],
            'method' => ['bail', 'sometimes', 'nullable', 'string', Rule::enum(PaymentMethod::class)],
            'range' => ['bail', 'sometimes', 'nullable', 'string', Rule::in(['day', 'week', 'month'])],
        ], [
            'search.string' => 'Search must be text.',
            'method.string' => 'Payment method must be text.',
            'method.enum' => 'Payment method must be cash or debit.',
            'range.string' => 'Date range must be text.',
            'range.in' => 'Date range must be day, week or month.',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'message' => 'The transaction filters are invalid.',
                'errors' => $validator->errors(),
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $filters = $validator->validated();
        $timezone = config('app.attendance_timezone');
        $store = $this->currentStore($request);

        $transactions = $store->transactions()
            ->when($filters['search'] ?? null, fn (Builder $query, string $search) => $query
                ->whereRaw('LOWER(transaction_code) LIKE ?', ['%'.mb_strtolower($search).'%']))
            ->when($filters['method'] ?? null, fn (Builder $query, string $method) => $query
                ->where('payment_method', $method))
            ->when($filters['range'] ?? null, function (Builder $query, string $range) use ($timezone): Builder {
                $localNow = CarbonImmutable::now($timezone);

                [$start, $end] = match ($range) {
                    'day' => [$localNow->startOfDay(), $localNow->endOfDay()],
                    'week' => [
                        $localNow->startOfWeek(Carbon::MONDAY)->startOfDay(),
                        $localNow->endOfWeek(Carbon::SUNDAY)->endOfDay(),
                    ],
                    'month' => [$localNow->startOfMonth()->startOfDay(), $localNow->endOfMonth()->endOfDay()],
                };

                return $query->whereBetween('transaction_date', [
                    $start->setTimezone('UTC'),
                    $end->setTimezone('UTC'),
                ]);
            })
            ->orderByDesc('transaction_date')
            ->orderByDesc('id_transaction')
            ->paginate(6);

        $data = $transactions->getCollection()
            ->map(fn (Transaction $transaction): array => (new TransactionResource($transaction))->resolve($request))
            ->values()
            ->all();

        return response()->json([
            'message' => 'Transactions of your store.',
            'data' => $data,
            'meta' => [
                'current_page' => $transactions->currentPage(),
                'last_page' => $transactions->lastPage(),
                'per_page' => $transactions->perPage(),
                'total' => $transactions->total(),
            ],
        ]);
    }

    /**
     * Summarize today's sales and return the store's five newest sales.
     */
    public function summary(Request $request): JsonResponse
    {
        $store = $this->currentStore($request);
        $localNow = CarbonImmutable::now(config('app.attendance_timezone'));

        $start = $localNow->startOfDay()->setTimezone('UTC');
        $end = $localNow->endOfDay()->setTimezone('UTC');

        $todayStats = $store->transactions()
            ->whereBetween('transaction_date', [$start, $end])
            ->selectRaw('COUNT(*) as today_count, COALESCE(SUM(total_price), 0) as today_total')
            ->first();

        $todayTotal = (float) ($todayStats->today_total ?? 0);
        $todayCount = (int) ($todayStats->today_count ?? 0);

        $recent = $store->transactions()
            ->orderByDesc('transaction_date')
            ->orderByDesc('id_transaction')
            ->limit(5)
            ->get()
            ->map(fn (Transaction $transaction): array => (new TransactionResource($transaction))->resolve($request))
            ->values()
            ->all();

        return response()->json([
            'message' => 'Sales summary.',
            'data' => [
                'today_total' => $todayTotal,
                'today_count' => $todayCount,
                'recent' => $recent,
            ],
        ]);
    }

    /**
     * Show one sale from the current store, including its saved item snapshots.
     */
    public function show(Request $request, string $code): JsonResponse
    {
        $transaction = $this->currentStore($request)->transactions()
            ->with('details.productDetail.product')
            ->where('transaction_code', strtoupper($code))
            ->first();

        if ($transaction === null) {
            return response()->json([
                'message' => self::NOT_FOUND_MESSAGE,
            ], Response::HTTP_NOT_FOUND);
        }

        return response()->json([
            'message' => 'Transaction details.',
            'data' => new TransactionResource($transaction),
        ]);
    }

    /**
     * Delete one sale from the current store without restoring its stock.
     */
    public function destroy(Request $request, string $code): JsonResponse
    {
        $transaction = $this->currentStore($request)->transactions()
            ->where('transaction_code', strtoupper($code))
            ->first();

        if ($transaction === null) {
            return response()->json([
                'message' => self::NOT_FOUND_MESSAGE,
            ], Response::HTTP_NOT_FOUND);
        }

        DB::transaction(function () use ($transaction): void {
            $transaction->delete();
        });

        return response()->json([
            'message' => 'Transaction deleted.',
            'data' => null,
        ]);
    }

    /**
     * Save a sale using current database prices and decrement the locked stock rows.
     */
    public function store(StoreTransactionRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee;

        if ($employee === null) {
            return response()->json([
                'message' => 'Only employees can record sales.',
            ], Response::HTTP_FORBIDDEN);
        }

        $store = $this->currentStore($request);
        $items = $request->validated('items');
        $productIds = collect($items)->pluck('id_product')->map(fn (mixed $id): int => (int) $id)->all();
        $code = $request->validated('transaction_code');
        $paymentMethod = $request->validated('payment_method');
        $sentTotal = $request->validated('total');

        $transaction = DB::transaction(function () use ($store, $employee, $user, $items, $productIds, $code, $paymentMethod, $sentTotal): Transaction {
            if ($store->transactions()->where('transaction_code', $code)->exists()) {
                throw $this->codeTakenException();
            }

            $products = $store->products()
                ->whereIn('id_product', $productIds)
                ->with(['detail' => fn ($query) => $query->lockForUpdate()])
                ->lockForUpdate()
                ->get()
                ->keyBy('id_product');

            $lines = [];
            $subtotalCents = 0;

            foreach ($items as $index => $item) {
                $product = $products->get((int) $item['id_product']);
                $detail = $product?->detail;

                if ($product === null || $detail === null) {
                    throw $this->fieldError(
                        "items.{$index}.id_product",
                        'This product is no longer available',
                    );
                }

                $quantity = (int) $item['quantity'];
                $stock = (int) $detail->stock;

                if ($quantity > $stock) {
                    throw $this->fieldError(
                        "items.{$index}.quantity",
                        "Only {$stock} left of {$product->product_name}",
                    );
                }

                $unitPriceCents = (int) round((float) $detail->price * 100);
                $lineSubtotalCents = $unitPriceCents * $quantity;
                $subtotalCents += $lineSubtotalCents;

                $lines[] = [
                    'product' => $product,
                    'detail' => $detail,
                    'quantity' => $quantity,
                    'unit_price_cents' => $unitPriceCents,
                    'subtotal_cents' => $lineSubtotalCents,
                ];
            }

            $taxCents = (int) round($subtotalCents * 11 / 100);
            $totalCents = $subtotalCents + $taxCents;
            $sentTotalCents = (int) round((float) $sentTotal * 100);

            if ($totalCents !== $sentTotalCents) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Prices have changed. Go back to review the order.',
                    'total' => round($totalCents / 100, 2),
                ], Response::HTTP_CONFLICT));
            }

            try {
                $transaction = $store->transactions()->create([
                    'id_employee' => $employee->id_employee,
                    'transaction_code' => $code,
                    'transaction_date' => now(),
                    'subtotal' => number_format($subtotalCents / 100, 2, '.', ''),
                    'tax' => number_format($taxCents / 100, 2, '.', ''),
                    'total_price' => number_format($totalCents / 100, 2, '.', ''),
                    'payment_method' => $paymentMethod,
                    'status' => 'Complete',
                    'cashier_name' => $user->name,
                ]);
            } catch (UniqueConstraintViolationException) {
                throw $this->codeTakenException();
            }

            foreach ($lines as $line) {
                $detail = $line['detail'];
                $product = $line['product'];

                $transaction->details()->create([
                    'id_pro_detail' => $detail->id_pro_detail,
                    'product_name' => $product->product_name,
                    'measurement_unit' => $detail->measurement_unit,
                    'amount' => $line['quantity'],
                    'unit_price' => number_format($line['unit_price_cents'] / 100, 2, '.', ''),
                    'subtotal' => number_format($line['subtotal_cents'] / 100, 2, '.', ''),
                ]);

                $detail->decrement('stock', $line['quantity']);
            }

            return $transaction->load('details.productDetail.product');
        });

        return response()->json([
            'message' => 'Transaction saved.',
            'data' => new TransactionResource($transaction),
        ], Response::HTTP_CREATED);
    }

    /**
     * Return a clean validation response for a product or quantity error.
     */
    private function fieldError(string $field, string $message): HttpResponseException
    {
        return new HttpResponseException(response()->json([
            'message' => 'The sale details are invalid.',
            'errors' => [$field => [$message]],
        ], Response::HTTP_UNPROCESSABLE_ENTITY));
    }

    /**
     * Return the conflict response used when a transaction code is already taken.
     */
    private function codeTakenException(): HttpResponseException
    {
        return new HttpResponseException(response()->json([
            'message' => 'This order code is already used.',
            'code_taken' => true,
        ], Response::HTTP_CONFLICT));
    }
}
