#!/bin/sh
# Kept so commands that run /opt/vsix/build-vsix.sh inside the builder image still work
exec node /opt/vsix/make-vsix.mjs --skip-build
