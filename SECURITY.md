# Security

Please report security problems privately, through **Security → Report a vulnerability** on this repository, not in a public issue. Don't include your own backup file or access tokens.

In scope: anything that lets another site or a saved link read or change a library, run script in the page, or obtain a Google token or YouTube key. Problems inside YouTube, Google or another provider's own player belong to that provider.

Only the latest version on the main branch is supported.

## What protects a library

- Only `http` and `https` links are accepted, and provider embeds are built from recognized IDs rather than from the pasted address.
- Backups and imports are validated field by field, with limits on size and count.
- A content security policy allows scripts only from this site, YouTube, Google sign-in and X.
- Google tokens are short-lived, stay in browser storage, and are never part of an export. There is no refresh token or client secret.

Anyone with access to your browser profile can open your library. It is not encrypted.
