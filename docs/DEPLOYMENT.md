# Deployment preparation

The repository includes a Render blueprint for one Node web service. The Express backend serves the built frontend and API on the same origin when SERVE_FRONTEND=true. Local development retains separate servers. Unknown API routes continue to return JSON errors and frontend navigation uses the SPA fallback.

The selected blueprint requests the free service plan. Review the hosting account's current plan terms before creating the service. This file is preparation and does not establish that a deployment exists.

The build runs npm ci --include=dev followed by npm run build. The service starts with npm start. Readiness checks use /ready. Node 24 is selected. Automatic deployment is disabled until the first deployment and account checks succeed.

Supply DATABASE_URL from the intended Neon database and set NEON_AUTH_URL and VITE_NEON_AUTH_URL to the same Auth endpoint. Supply secrets through the hosting environment, never through Git. The VITE_ URL is public and must be available at build time. The private database URL belongs only to the server.

On Render, the backend derives the allowed frontend origin from RENDER_EXTERNAL_URL unless FRONTEND_URL is explicitly set. Add the exact deployed HTTPS origin to Neon's trusted Auth domains before testing Google sign-in and invitations. Localhost access is only for local development.

All current migrations have been applied to the isolated Manage app test project. This blueprint does not apply migrations or change the older Manage database. A separate production database, production email delivery and OAuth configuration require verification before calling this a production release.

After deployment, verify the home page, readiness, unauthenticated API rejection, sign-in redirect, team creation, assignment save and reload, invitation acceptance and sign-out. Repeat on a phone using the deployed address with the local servers stopped. Verify inbox delivery and recovery with an actual inbox. Record the public URL and results in the live verification report.

## Deployment evidence

Keep the deployment record separate from the application configuration:

1. Record the public service URL and Render deployment identifier.
2. Confirm `/health`, `/ready`, the home page and a frontend route all respond successfully.
3. Confirm API failures remain JSON and do not serve the SPA fallback.
4. Use a disposable team for sign-in, creation, reload, invitation and sign-out checks.
5. Verify Neon's allowed origins include the exact deployed HTTPS origin.
6. Repeat sign-in and inbox flows with real provider configuration before public release.

Do not mark a check complete until the result includes the account, team, environment or browser boundary used for the test.
