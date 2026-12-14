# Security

This release is a local single-server application. Please do not submit real credentials or private datasets in a public issue. Reproduce problems using a minimal synthetic input.

## Local operations

Use Node 24+, keep the app and browser updated, and restrict filesystem access to `.data`. Export account data from the profile or stop the server before copying the SQLite database. Never copy only an active WAL database file; use a SQLite-consistent backup or stop the process first. Source releases intentionally exclude all account databases, cookies, local logs and installed dependencies.

## If you adapt it for public hosting

The supplied HTTP adapter binds to 127.0.0.1 and only accepts its loopback Host names. A public host needs an intentional trusted-origin/Host configuration, HTTPS, secure-cookie verification, persisted storage, a backup/restore plan, operator contact and retention policy. Configure rate limiting at the reverse proxy as well. Add password recovery and email ownership verification through a real provider if your service requires them. Do not blindly trust forwarded request headers. This release does not include a cloud deployment or an external security audit.

## Password and session implementation

PBKDF2-HMAC-SHA256 uses a unique salt and 600,000 iterations. No plaintext passwords or raw session tokens are stored. Session cookies are HttpOnly, SameSite Strict, seven days, with Secure when the worker URL uses HTTPS. Server-side authentication and owner checks protect every record read/write/export. Version checks reject conflicting changes; request IDs make retried mutations idempotent.

Reference: [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#pbkdf2). This is implementation guidance, not a claim of certification.
