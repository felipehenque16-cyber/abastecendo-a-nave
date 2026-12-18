# Security policy — Feirê

## Reporting

Do not publish exploit details or credentials in issues. Report suspected vulnerabilities privately to the repository owner through GitHub's private vulnerability reporting feature, when available.

## Current architecture

Feirê is a browser-only static application. Google sign-in and Firestore access are performed by the Firebase Web SDK in the browser. There is no application server, server-side session, administrator route, payment processor, or server-side file upload endpoint in this repository.

## Required Firebase Console controls

The following controls cannot be safely configured from this static repository and must be verified in the Firebase/Google Cloud project:

- Firestore Security Rules must require an authenticated user and restrict each user to their own UID-scoped document. Never rely on client-side checks as authorization.
- Enable Firebase App Check for the web app and enforce it for Firestore where compatible with the deployed domains.
- Restrict the browser API key by HTTP referrer to the exact production domains and enable only the required APIs. A Firebase Web API key is public configuration, not a password; it must not be treated as an authorization control.
- Review Authentication authorized domains and OAuth consent configuration.
- Review Firebase Authentication provider settings, account protections, and abuse protections.
- Review Firestore usage, quotas, backups, and monitoring.

## Known implementation constraints

- Google OAuth is the only sign-in method in the current client. Password hashing and password-reset-link expiry are managed by Firebase Authentication and are not implemented by this application.
- No payment or administrator functionality exists in the current repository.
- Client-side prices and totals are estimates for shopping-list planning, not payment authorization.
- Client-side validation improves usability but cannot replace server-side validation. A future server/API must validate all untrusted input and enforce request limits.
- The current page uses inline JavaScript and inline event handlers. The Vercel Content Security Policy therefore temporarily allows inline scripts/styles for compatibility. This is a transitional policy, not a strict nonce/hash-based CSP. Remove inline code and event handlers before tightening it.
- The application imports JSON backups in the browser. File-size, schema, and data-shape validation must be enforced before accepting imported content.

## Secret handling

Never commit .env files, service-account JSON, private keys, OAuth client secrets, or server credentials. Firebase browser configuration may be visible in client code; restrict its API key and secure the database with Firebase Rules and App Check.

A full-history Gitleaks scan runs on pushes, pull requests, weekly, and manually. Any confirmed credential exposure must be revoked at its issuing provider and replaced through the provider's secure configuration flow. Rewriting Git history alone does not revoke a credential.
