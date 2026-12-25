<?php

namespace App\Http\Requests\Concerns;

/**
 * The rules and messages for an optional "image" upload, shared by the
 * category and product forms. The limits match the overlays' "JPG, PNG or
 * WebP, max 2 MB" hint. A file larger than PHP's 2 MB upload limit arrives
 * as a failed upload, which reports the same size message.
 */
trait ValidatesImage
{
    /**
     * The largest image accepted, in kilobytes.
     */
    public const IMAGE_MAX_KILOBYTES = 2048;

    /**
     * The largest width and height accepted, in pixels.
     */
    public const IMAGE_MAX_PIXELS = 4000;

    /**
     * The message for a file that isn't a JPG, PNG or WebP image.
     */
    public const IMAGE_TYPE_MESSAGE = 'Image must be a JPG, PNG or WebP file';

    /**
     * The message for an image larger than 2 MB.
     */
    public const IMAGE_SIZE_MESSAGE = 'Image must be 2 MB or smaller';

    /**
     * The rules for the optional "image" field.
     *
     * @return list<string>
     */
    protected function imageRules(): array
    {
        return [
            'bail',
            'nullable',
            'file',
            'image',
            'mimes:jpg,jpeg,png,webp',
            'max:'.self::IMAGE_MAX_KILOBYTES,
            'dimensions:max_width='.self::IMAGE_MAX_PIXELS.',max_height='.self::IMAGE_MAX_PIXELS,
        ];
    }

    /**
     * The messages for the "image" field's rules.
     *
     * @return array<string, string>
     */
    protected function imageMessages(): array
    {
        return [
            'image.uploaded' => self::IMAGE_SIZE_MESSAGE,
            'image.file' => self::IMAGE_TYPE_MESSAGE,
            'image.image' => self::IMAGE_TYPE_MESSAGE,
            'image.mimes' => self::IMAGE_TYPE_MESSAGE,
            'image.max' => self::IMAGE_SIZE_MESSAGE,
            'image.dimensions' => 'Image must be at most '.self::IMAGE_MAX_PIXELS.' × '.self::IMAGE_MAX_PIXELS.' pixels',
            'remove_image.boolean' => 'remove_image must be true or false',
        ];
    }
}
