#!/bin/sh
set -eu
cd "$(dirname "$0")/../../../../.."
exec /usr/bin/env -i CI=1 NO_COLOR=1 PATH=/opt/homebrew/bin:/usr/bin:/bin NODE_DISABLE_COMPILE_CACHE=1 TR_SECRETS_NO_KEYCHAIN=1 TR_SECRETS_NO_HOST_CARRIER=1 TR_ENV_FILE=/nonexistent/total-recall-test/tr.env /opt/homebrew/bin/node node_modules/vitest/vitest.mjs run test/configuration-connection.spec.mjs test/google-oauth.spec.mjs test/secrets-rekey.spec.mjs
