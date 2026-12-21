# Assignment tracker frontend

React and TypeScript application built with Vite. Follow the [root setup guide](../README.md) for local sample data or hosted configuration.

From the repository root, npm run dev:frontend starts the hosted frontend development server. npm run dev:local starts a separate sample workspace with an in-memory backend. Run npm run build:frontend, npm run test:frontend and npm run lint --workspace frontend for frontend checks.

Set VITE_NEON_AUTH_URL and VITE_API_URL in frontend/.env for hosted use. The frontend displays setup guidance when Auth is unconfigured. Database credentials belong exclusively in the backend.

