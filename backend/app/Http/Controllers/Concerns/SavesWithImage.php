<?php

namespace App\Http\Controllers\Concerns;

use App\Exceptions\ImageUploadFailed;
use App\Services\ImageKit;
use Closure;
use Illuminate\Http\UploadedFile;
use Throwable;

/**
 * Upload an optional image to ImageKit, then save the record that points to
 * it. If the save fails for any reason, the new image is deleted again, so
 * ImageKit never keeps a file that no record uses.
 */
trait SavesWithImage
{
    /**
     * Upload $file (if any) and pass its URL and file ID to $save.
     *
     * @template TResult
     *
     * @param  Closure(?array{url: string, file_id: string}): TResult  $save
     * @return TResult
     *
     * @throws ImageUploadFailed
     */
    protected function saveWithImage(ImageKit $imageKit, ?UploadedFile $file, string $folder, string $name, Closure $save): mixed
    {
        $image = $file === null ? null : $imageKit->upload($file, $folder, $name);

        try {
            return $save($image);
        } catch (Throwable $exception) {
            $imageKit->delete($image['file_id'] ?? null);

            throw $exception;
        }
    }
}
