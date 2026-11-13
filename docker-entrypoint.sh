#!/bin/sh
set -e

# Ensure SQLite data directory exists and is owned by the non-root node user
mkdir -p /app/data
chown -R node:node /app/data

# Execute the main container process as the unprivileged node user
exec su-exec node "$@"
