# AMO website access — candidate implementation (not live)

This branch adds the Shop Admin > Bảo mật truy cập panel for AMO owners/super admins and an independent same-origin Worker storefront gate. It does **not** change the existing shop engine or GitHub Pages production deployment. No password or token belongs in Git.

## Deployment prerequisite
The existing website is GitHub Pages and the custom domain uses external VCloudDNS. A production deployment needs an authorized Worker account and an approved hostname/DNS cutover. Do not merge/repoint DNS until the preview passes and domain ownership is confirmed. If the website must be fully confidential, the public repository/previous URLs and separate commerce API (including public product endpoints and remote images) must be reviewed and protected independently; this implementation gates served storefront requests on the Worker domain, not all other origins.

## Test and preview
1. On a clean checkout, run `node site-access/test.mjs`.
2. Run `python site-access/stage.py` to prepare tracked public assets. Review the staged asset manifest and all routes, especially journal pages and product media.
3. With an authorized Cloudflare account, use Wrangler to deploy the Worker to a preview address (do not attach the production domain yet). `run_worker_first = true` is mandatory so an asset cannot bypass the gate. The Durable Object stores access state, password verifier, rate limits and hashed session IDs; no secret in the public bundle.
4. Sign into Shop Admin at the preview URL using the existing AMO owner login; verify a staff member cannot view/change settings. In **Bảo mật truy cập**, enter/confirm a unique password (12–128 chars) and save. The default is unlocked. Enable only when the owner is ready; the shop-admin remains reachable with its existing authentication. Test multiple URLs, images, journal, product detail, cart, checkout, account, admin functions, CORS and both hostname variants. Worker preview may require explicit origin allowance from existing engine and HUB; do not weaken authentication or allow arbitrary origins.
5. After verified preview and owner approval, attach both production hostnames using Cloudflare custom domains and update/reconfigure DNS with its owner. Keep existing email records. Review original public GitHub Pages URL and disable the old public Pages deployment if the goal includes removing alternate routes. Keep the repo and commerce API privacy limitations explicit.
6. Roll back by restoring the previously recorded DNS/Pages target, not deleting existing site/data. The gate may also be disabled from Owner Shop Admin without needing the visitor password.

## API
`GET /_hc_access/admin` returns only `{enabled,configured}`.
`PATCH /_hc_access/admin` expects `{enabled:boolean,password?:string}` and a valid existing owner or super access token for AMO.
Changing the password or gate state invalidates old visitor sessions. Visitor sessions expire in 12h; 5 failed attempts per source address / 15 min. Password never returned and not stored in browser or repository. Admin login remains separate.

Test scope: local Node simulation covers gate routes, signed-in owner/staff, incorrect password, session, resources, rotation, rate limiting, CSRF, disable, recovery. No live Cloudflare deployment or real API owner round-trip has been executed.
