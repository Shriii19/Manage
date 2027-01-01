# Release acceptance checks

This document defines the evidence needed to call the deployment complete. Passing the local build does not establish a successful hosted deployment.

| Check | Required evidence | Current state |
| --- | --- | --- |
| Regression checks | Frontend and backend tests, lint and production builds pass | 28 tests pass, including three HTTP routing tests. Lint and builds pass locally |
| User account | Google redirects back to the app and opens the intended account | Awaiting observation of the signed-in browser |
| Saved work | Create a named test assignment, reload and verify its fields | Verified previously with synthetic accounts. Repeat with the user's account |
| Team isolation | Other accounts cannot read or change unrelated teams | Covered by isolated API regression tests |
| Deployment routing | Home page and frontend navigation load, APIs retain JSON errors | Previously smoke-tested locally. Repeat on the public service |
| Missing assets | A missing JavaScript or CSS file returns 404 instead of the SPA HTML | Verified over local HTTP with wildcard, HTML and JavaScript Accept headers. Existing assets still load |
| Hosting | Render reports a successful deployment and provides a working HTTPS address | Not deployed |
| Auth domain | The exact deployed origin is trusted by Neon and Google sign-in returns there | Pending public address |
| Device access | The public site works from a phone after local servers stop | Pending deployment |
| Recovery | Verification and reset codes arrive in an actual inbox and complete their flows | Provider endpoints checked. Inbox completion remains unverified |

No pull request was created. The review did not compare a feature branch with main because no feature-branch baseline was selected. The browser's automatic approval review failed due to a usage limit while attempting to observe Render. This prevents browser publication and signed-in-session verification until browser access is available again. The denial was not treated as evidence that the user's sign-in failed.

## Public release gate

A public release is complete only when the pending hosting, Auth and recovery rows are supported by observed evidence:

- The public URL and Render deployment are recorded.
- Neon and the provider trust that exact HTTPS origin.
- A real user can sign in, create or reload work and sign out.
- Verification and password recovery codes arrive and complete successfully.
- A phone can use the public site with local development servers stopped.
- The deployed database and provider configuration remain within the intended release environment.

Local pass status must not be reused as evidence for these hosted checks.
