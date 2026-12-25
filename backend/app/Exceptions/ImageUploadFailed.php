<?php

namespace App\Exceptions;

use Exception;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\Response;

/**
 * An image couldn't be uploaded to ImageKit, so nothing was saved.
 *
 * - notConfigured(): there is no private key in backend/.env. Answers 503
 *   and isn't logged, because it's a setup step rather than an error.
 * - requestFailed(): ImageKit couldn't be reached or refused the upload.
 *   Answers 502 and is logged with ImageKit's status and reply.
 */
class ImageUploadFailed extends Exception
{
    /**
     * The message shown when image uploads aren't set up yet.
     */
    public const NOT_CONFIGURED_MESSAGE = "Image uploads aren't set up yet. Add the ImageKit private key to backend/.env.";

    /**
     * The message shown when ImageKit rejects or misses the upload.
     */
    public const REQUEST_FAILED_MESSAGE = "Couldn't upload the image. Please try again.";

    /**
     * @param  array<string, mixed>  $details  What ImageKit answered, for the log.
     */
    private function __construct(
        string $message,
        private readonly int $status,
        private readonly array $details = [],
    ) {
        parent::__construct($message);
    }

    /**
     * There is no ImageKit private key configured.
     */
    public static function notConfigured(): self
    {
        return new self(self::NOT_CONFIGURED_MESSAGE, Response::HTTP_SERVICE_UNAVAILABLE);
    }

    /**
     * ImageKit couldn't be reached, or answered with an error.
     *
     * @param  array<string, mixed>  $details
     */
    public static function requestFailed(array $details): self
    {
        return new self(self::REQUEST_FAILED_MESSAGE, Response::HTTP_BAD_GATEWAY, $details);
    }

    /**
     * The HTTP status the API answers with.
     */
    public function status(): int
    {
        return $this->status;
    }

    /**
     * Skip logging when uploads simply aren't set up. Returning false lets
     * Laravel log every other failure as usual.
     */
    public function report(): bool
    {
        return $this->status === Response::HTTP_SERVICE_UNAVAILABLE;
    }

    /**
     * Add ImageKit's answer to the log entry.
     *
     * @return array<string, mixed>
     */
    public function context(): array
    {
        return $this->details;
    }

    /**
     * Render the exception as the API's error shape.
     */
    public function render(): JsonResponse
    {
        return response()->json(['message' => $this->getMessage()], $this->status);
    }
}
