# Deployment preparation

The repository includes a Render blueprint for one Node web service. The Express backend serves the built frontend and API on the same origin when SERVE_FRONTEND=true. Local development retains separate servers. Unknown API routes continue to return JSON errors and frontend navigation uses the SPA fallback.

The selected blueprint requests the free service plan. Review the hosting account's current plan terms before creating the service. This file is preparation and does not establish that a deployment exists.

The build runs npm ci --include=dev followed by npm run build. The service starts with npm start. Readiness checks use /ready. Node 24 is selected. Automatic deployment is disabled until the first deployment and account checks succeed.

Supply DATABASE_URL from the intended Neon database and set NEON_AUTH_URL and VITE_NEON_AUTH_URL to the same Auth endpoint. Supply secrets through the hosting environment, never through Git. The VITE_ URL is public and must be available at build time. The private database URL belongs only to the server.

On Render, the backend derives the allowed frontend origin from RENDER_EXTERNAL_URL unless FRONTEND_URL is explicitly set. Add the exact deployed HTTPS origin to Neon's trusted Auth domains before testing Google sign-in and invitations. Localhost access is only for local development.

All current migrations have been applied to the isolated Manage app test project. This blueprint does not apply migrations or change the older Manage database. A separate production database, production email delivery and OAuth configuration require verification before calling this a production release.

After deployment, verify the home page, readiness, unauthenticated API rejection, sign-in redirect, team creation, assignment save and reload, invitation acceptance and sign-out. Repeat on a phone using the deployed address with the local servers stopped. Verify inbox delivery and recovery with an actual inbox. Record the public URL and results in the live verification report.
