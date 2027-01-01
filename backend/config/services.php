<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    /*
    | Category and product images are uploaded to ImageKit by the backend.
    | Only the private key is secret; it never leaves the server. Images go
    | into the "Categories" and "Products" subfolders of "folder".
    */
    'imagekit' => [
        'private_key' => env('IMAGEKIT_PRIVATE_KEY'),
        'folder' => env('IMAGEKIT_FOLDER', '/Erusea'),
        'upload_url' => 'https://upload.imagekit.io/api/v1/files/upload',
        'api_url' => 'https://api.imagekit.io/v1',
        'timeout' => 20,
    ],

    /*
    | In production Vercel sends this secret with every request it forwards
    | to the API. When it is set, requests without it are rejected (see
    | EnsureRequestCameThroughVercel). Leave it empty in development.
    */
    'vercel' => [
        'origin_secret' => env('ORIGIN_SECRET'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
