# AMO website access — production

Production site served by GitHub Pages, DNS unchanged. Public HTML loads /js/site-access.js and checks the Cloudflare Worker amo-site-access. The Worker stores the salted PBKDF2 password digest, expiration and revocable session tokens in a dedicated Durable Object. Visitors receive an opaque token; their password is not stored in the browser. Admin uses existing bearer login, allows only the AMO owner, superadmin and approved user:amo manager from store_amo. Exact production origins only.

The setting in Shop Admin / Tài khoản & bảo mật is OFF by default. Set a new password of at least 12 characters, set session duration, and enable. The separate account password is unchanged. This browser-level gate is a convenience mechanism, not confidential-content security: GitHub Pages source, assets and public APIs remain publicly accessible, and disabling/bypassing JavaScript bypasses the visual lock. Keep sensitive data off the public site. Gate does not apply to admin/recovery pages or other hostnames. For origin-level security use a server-side proxy or protected hosting.

Deploy with Wrangler using this directory and the existing Cloudflare account. Test backend locally with node test.mjs. Restore previous Git revision to remove the browser gate; disable the website gate through the admin panel as a quick recovery.
