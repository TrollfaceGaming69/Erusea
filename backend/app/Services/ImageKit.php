<?php

namespace App\Services;

use App\Exceptions\ImageUploadFailed;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/**
 * Uploads category and product images to ImageKit and deletes them again,
 * through ImageKit's REST API with the private key from config/services.php.
 *
 * Files go into "{folder}/Categories" or "{folder}/Products". ImageKit adds
 * a random suffix to each file name, so uploads never replace each other.
 * Deleting never throws: a file that can't be deleted is only logged, so a
 * save or delete in the app still succeeds.
 */
class ImageKit
{
    /**
     * The subfolder for category images.
     */
    public const CATEGORIES_FOLDER = 'Categories';

    /**
     * The subfolder for product images.
     */
    public const PRODUCTS_FOLDER = 'Products';

    /**
     * Whether a private key is configured, so uploads can work.
     */
    public function isConfigured(): bool
    {
        return filled(config('services.imagekit.private_key'));
    }

    /**
     * Upload an image and return its public URL and ImageKit file ID.
     *
     * The file is named after $name, for example "store-12-bakery.webp".
     *
     * @return array{url: string, file_id: string}
     *
     * @throws ImageUploadFailed
     */
    public function upload(UploadedFile $file, string $folder, string $name): array
    {
        if (! $this->isConfigured()) {
            throw ImageUploadFailed::notConfigured();
        }

        $fileName = (Str::slug($name) ?: 'image').'.'.($file->extension() ?: 'jpg');

        try {
            $response = $this->client()
                ->attach('file', $file->getContent(), $fileName)
                ->post(config('services.imagekit.upload_url'), [
                    'fileName' => $fileName,
                    'folder' => $this->folderPath($folder),
                    'useUniqueFileName' => 'true',
                ]);
        } catch (ConnectionException $exception) {
            throw ImageUploadFailed::requestFailed(['reason' => $exception->getMessage()]);
        }

        $url = $response->json('url');
        $fileId = $response->json('fileId');

        if ($response->failed() || ! is_string($url) || ! is_string($fileId)) {
            throw ImageUploadFailed::requestFailed([
                'status' => $response->status(),
                'response' => $response->json() ?? $response->body(),
            ]);
        }

        return ['url' => $url, 'file_id' => $fileId];
    }

    /**
     * Delete one image. A missing file ID does nothing.
     */
    public function delete(?string $fileId): void
    {
        $this->deleteMany([$fileId]);
    }

    /**
     * Delete several images in one request. Missing file IDs are skipped,
     * and a file ImageKit no longer has counts as deleted.
     *
     * @param  iterable<?string>  $fileIds
     */
    public function deleteMany(iterable $fileIds): void
    {
        $fileIds = collect($fileIds)->filter(fn (?string $fileId): bool => filled($fileId))->unique()->values();

        if ($fileIds->isEmpty()) {
            return;
        }

        if (! $this->isConfigured()) {
            Log::warning('ImageKit files were not deleted because no private key is configured.', [
                'file_ids' => $fileIds->all(),
            ]);

            return;
        }

        try {
            $response = $fileIds->count() === 1
                ? $this->client()->delete(config('services.imagekit.api_url').'/files/'.rawurlencode($fileIds->first()))
                : $this->client()->post(config('services.imagekit.api_url').'/files/batch/deleteByFileIds', [
                    'fileIds' => $fileIds->all(),
                ]);
        } catch (ConnectionException $exception) {
            Log::warning('ImageKit files could not be deleted.', [
                'file_ids' => $fileIds->all(),
                'reason' => $exception->getMessage(),
            ]);

            return;
        }

        if ($response->failed() && $response->status() !== Response::HTTP_NOT_FOUND) {
            Log::warning('ImageKit files could not be deleted.', [
                'file_ids' => $fileIds->all(),
                'status' => $response->status(),
                'response' => $response->json() ?? $response->body(),
            ]);
        }
    }

    /**
     * An HTTP client that logs in with the private key. ImageKit uses it as
     * the Basic auth username with an empty password.
     */
    private function client(): PendingRequest
    {
        return Http::withBasicAuth((string) config('services.imagekit.private_key'), '')
            ->acceptJson()
            ->timeout((int) config('services.imagekit.timeout'));
    }

    /**
     * The full ImageKit folder for a subfolder, such as "/Erusea/Products".
     */
    private function folderPath(string $folder): string
    {
        $root = trim((string) config('services.imagekit.folder'), '/');

        return '/'.ltrim($root.'/'.$folder, '/');
    }
}
