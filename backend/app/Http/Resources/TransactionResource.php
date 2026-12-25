<?php

namespace App\Http\Resources;

use App\Models\Transaction;
use App\Models\TransactionDetail;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A sale returned to the admin or employee application. Money is returned
 * as numbers, and "items" is only included when the sale's details are
 * loaded. Each item's "img_url" comes from the product while it still
 * exists, otherwise it is null.
 *
 * @mixin Transaction
 */
class TransactionResource extends JsonResource
{
    /**
     * Transform the transaction into the public API representation.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'code' => $this->transaction_code,
            'transaction_date' => $this->transaction_date?->toIso8601String(),
            'payment_method' => $this->payment_method->value,
            'cashier_name' => $this->cashier_name,
            'subtotal' => (float) $this->subtotal,
            'tax' => (float) $this->tax,
            'total' => (float) $this->total_price,
            'items' => $this->whenLoaded('details', fn () => $this->details
                ->map(fn (TransactionDetail $detail): array => [
                    'name' => $detail->product_name,
                    'unit' => $detail->measurement_unit,
                    'unit_price' => (float) $detail->unit_price,
                    'quantity' => $detail->amount,
                    'subtotal' => (float) $detail->subtotal,
                    'img_url' => $detail->productDetail?->product?->img_url,
                ])
                ->values()),
        ];
    }
}
