<?php

namespace Tests\Feature;

use App\Exceptions\ImageUploadFailed;
use App\Services\ImageKit;
use Illuminate\Http\Client\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

class ImageKitTest extends TestCase
{
    private const PRIVATE_KEY = 'private_test_key';

    private const UPLOAD_URL = 'https://upload.imagekit.io/api/v1/files/upload';

    private const FILES_URL = 'https://api.imagekit.io/v1/files';

    private ImageKit $imageKit;

    protected function setUp(): void
    {
        parent::setUp();

        config(['services.imagekit.private_key' => self::PRIVATE_KEY, 'services.imagekit.folder' => '/Erusea']);
        $this->imageKit = new ImageKit;
    }

    /**
     * ImageKit's answer to a successful upload.
     *
     * @return array<string, mixed>
     */
    private function uploadResponse(): array
    {
        return [
            'fileId' => '6286329dfef1b033aee60211',
            'name' => 'store-12-bakery_S-PgGysnR.jpg',
            'url' => 'https://ik.imagekit.io/erusea/Erusea/Categories/store-12-bakery_S-PgGysnR.jpg',
            'width' => 100,
            'height' => 100,
        ];
    }

    /**
     * The value of one text field of a multipart request.
     */
    private function multipartField(Request $request, string $name): mixed
    {
        return collect($request->data())->firstWhere('name', $name)['contents'] ?? null;
    }

    private function sentWithPrivateKey(Request $request): bool
    {
        return $request->hasHeader('Authorization', 'Basic '.base64_encode(self::PRIVATE_KEY.':'));
    }

    public function test_an_upload_sends_the_file_to_the_folder_and_returns_its_url_and_file_id(): void
    {
        Http::fake([self::UPLOAD_URL => Http::response($this->uploadResponse())]);
        $file = UploadedFile::fake()->image('photo.jpg', 100, 100);

        $uploaded = $this->imageKit->upload($file, ImageKit::CATEGORIES_FOLDER, 'store-12 Bakery');

        $this->assertSame([
            'url' => 'https://ik.imagekit.io/erusea/Erusea/Categories/store-12-bakery_S-PgGysnR.jpg',
            'file_id' => '6286329dfef1b033aee60211',
        ], $uploaded);

        Http::assertSentCount(1);
        Http::assertSent(fn (Request $request): bool => $request->method() === 'POST'
            && $request->url() === self::UPLOAD_URL
            && $this->sentWithPrivateKey($request)
            && $request->isMultipart()
            && $request->hasFile('file', $file->getContent(), 'store-12-bakery.jpg')
            && $this->multipartField($request, 'fileName') === 'store-12-bakery.jpg'
            && $this->multipartField($request, 'folder') === '/Erusea/Categories'
            && $this->multipartField($request, 'useUniqueFileName') === 'true');
    }

    public function test_product_images_go_into_the_products_subfolder_of_the_configured_folder(): void
    {
        config(['services.imagekit.folder' => 'Shop/Images/']);
        Http::fake([self::UPLOAD_URL => Http::response($this->uploadResponse())]);

        $this->imageKit->upload(UploadedFile::fake()->image('photo.png'), ImageKit::PRODUCTS_FOLDER, 'store-3-croissant');

        Http::assertSent(fn (Request $request): bool => $this->multipartField($request, 'folder') === '/Shop/Images/Products'
            && $this->multipartField($request, 'fileName') === 'store-3-croissant.png');
    }

    public function test_an_upload_without_a_private_key_fails_with_503_and_sends_nothing(): void
    {
        config(['services.imagekit.private_key' => '']);
        Http::fake();

        try {
            $this->imageKit->upload(UploadedFile::fake()->image('photo.jpg'), ImageKit::PRODUCTS_FOLDER, 'store-1-tea');
            $this->fail('The upload should have failed.');
        } catch (ImageUploadFailed $exception) {
            $this->assertSame(503, $exception->status());
            $this->assertSame(ImageUploadFailed::NOT_CONFIGURED_MESSAGE, $exception->getMessage());
            $this->assertTrue($exception->report(), 'A missing key should not be logged as an error.');
        }

        $this->assertFalse($this->imageKit->isConfigured());
        Http::assertNothingSent();
    }

    public function test_an_upload_imagekit_rejects_fails_with_502_and_keeps_imagekits_answer_for_the_log(): void
    {
        Http::fake([self::UPLOAD_URL => Http::response(['message' => 'Your account cannot be authenticated.'], 401)]);

        try {
            $this->imageKit->upload(UploadedFile::fake()->image('photo.jpg'), ImageKit::PRODUCTS_FOLDER, 'store-1-tea');
            $this->fail('The upload should have failed.');
        } catch (ImageUploadFailed $exception) {
            $this->assertSame(502, $exception->status());
            $this->assertSame(ImageUploadFailed::REQUEST_FAILED_MESSAGE, $exception->getMessage());
            $this->assertFalse($exception->report(), 'A failed upload should be logged.');
            $this->assertSame([
                'status' => 401,
                'response' => ['message' => 'Your account cannot be authenticated.'],
            ], $exception->context());
        }
    }

    public function test_an_upload_answer_without_a_url_counts_as_a_failure(): void
    {
        Http::fake([self::UPLOAD_URL => Http::response(['fileId' => 'abc'])]);

        $this->expectExceptionObject(ImageUploadFailed::requestFailed([]));

        $this->imageKit->upload(UploadedFile::fake()->image('photo.jpg'), ImageKit::PRODUCTS_FOLDER, 'store-1-tea');
    }

    public function test_an_upload_that_cannot_reach_imagekit_fails_with_502(): void
    {
        Http::fake([self::UPLOAD_URL => Http::failedConnection('Connection timed out')]);

        try {
            $this->imageKit->upload(UploadedFile::fake()->image('photo.jpg'), ImageKit::PRODUCTS_FOLDER, 'store-1-tea');
            $this->fail('The upload should have failed.');
        } catch (ImageUploadFailed $exception) {
            $this->assertSame(502, $exception->status());
        }
    }

    public function test_the_exceptions_render_as_the_apis_error_shape(): void
    {
        $notConfigured = ImageUploadFailed::notConfigured()->render();
        $failed = ImageUploadFailed::requestFailed(['status' => 500])->render();

        $this->assertSame(503, $notConfigured->getStatusCode());
        $this->assertSame(['message' => ImageUploadFailed::NOT_CONFIGURED_MESSAGE], $notConfigured->getData(true));
        $this->assertSame(502, $failed->getStatusCode());
        $this->assertSame(['message' => "Couldn't upload the image. Please try again."], $failed->getData(true));
    }

    public function test_deleting_one_image_deletes_it_by_file_id(): void
    {
        Http::fake([self::FILES_URL.'/*' => Http::response(null, 204)]);

        $this->imageKit->delete('6286329dfef1b033aee60211');

        Http::assertSentCount(1);
        Http::assertSent(fn (Request $request): bool => $request->method() === 'DELETE'
            && $request->url() === self::FILES_URL.'/6286329dfef1b033aee60211'
            && $this->sentWithPrivateKey($request));
    }

    public function test_deleting_several_images_sends_one_batch_request_without_duplicates_or_blanks(): void
    {
        Http::fake([self::FILES_URL.'/batch/deleteByFileIds' => Http::response(['successfullyDeletedFileIds' => ['a', 'b']])]);

        $this->imageKit->deleteMany(['a', null, 'b', '', 'a']);

        Http::assertSentCount(1);
        Http::assertSent(fn (Request $request): bool => $request->method() === 'POST'
            && $request->url() === self::FILES_URL.'/batch/deleteByFileIds'
            && $this->sentWithPrivateKey($request)
            && $request['fileIds'] === ['a', 'b']);
    }

    public function test_deleting_without_a_file_id_sends_nothing(): void
    {
        Http::fake();

        $this->imageKit->delete(null);
        $this->imageKit->deleteMany([null, '']);

        Http::assertNothingSent();
    }

    public function test_a_file_imagekit_no_longer_has_counts_as_deleted(): void
    {
        Log::spy();
        Http::fake([self::FILES_URL.'/*' => Http::response(['message' => 'The requested file does not exist.'], 404)]);

        $this->imageKit->delete('gone');

        Log::shouldNotHaveReceived('warning');
    }

    public function test_a_failed_delete_is_logged_instead_of_thrown(): void
    {
        Log::spy();
        Http::fake([self::FILES_URL.'/*' => Http::response(['message' => 'Server error'], 500)]);

        $this->imageKit->delete('abc');

        Log::shouldHaveReceived('warning')->once()->withArgs(fn (string $message, array $context): bool => $context['file_ids'] === ['abc']
            && $context['status'] === 500);
    }

    public function test_a_delete_that_cannot_reach_imagekit_is_logged_instead_of_thrown(): void
    {
        Log::spy();
        Http::fake([self::FILES_URL.'/*' => Http::failedConnection()]);

        $this->imageKit->delete('abc');

        Log::shouldHaveReceived('warning')->once();
    }

    public function test_deleting_without_a_private_key_logs_the_file_ids_and_sends_nothing(): void
    {
        config(['services.imagekit.private_key' => null]);
        Log::spy();
        Http::fake();

        $this->imageKit->delete('abc');

        Http::assertNothingSent();
        Log::shouldHaveReceived('warning')->once()->withArgs(fn (string $message, array $context): bool => $context === ['file_ids' => ['abc']]);
    }

    public function test_tests_cannot_reach_the_real_imagekit(): void
    {
        $this->expectException(\RuntimeException::class);

        $this->imageKit->delete('abc');
    }
}
