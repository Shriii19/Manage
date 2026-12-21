# Legacy database

This directory preserves the original standalone Postgres schema and Docker setup for historical reference. The current application uses committed migrations in backend/drizzle, including references to Neon Auth accounts. Follow the [root setup guide](../README.md) for current installation.

Do not apply this legacy schema to a current hosted database. For a disposable sample of the current app, run npm run dev:local from the repository root.

