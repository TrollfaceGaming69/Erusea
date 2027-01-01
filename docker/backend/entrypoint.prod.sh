#!/bin/sh
# Entrypoint of the production image (Dockerfile.prod).
#
# Railway passes the app's settings as environment variables when the
# container starts, not when the image is built, so config, routes, events
# and views are cached here. There is no .env file, and migrations run in
# Railway's pre-deploy step, not here.
set -e
cd /var/www/html

php artisan optimize --no-interaction

exec "$@"
