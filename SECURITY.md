# Security

Please report vulnerabilities privately through GitHub's **Report a vulnerability** button (Security tab) rather
than in a public issue. Include steps to reproduce; you'll get an answer within a few days.

What the app protects and how is summarised in the README (“How it works → Security”); regression checks for every
fixed issue live in `tests/`.

Never commit secrets: the admin password (`ADMIN_PASSWORD`) and the VAPID private key (`VAPID_PRIVATE_JWK`) are
Cloudflare secrets, and local values live in gitignored `.dev.vars` files.
