# Security

<!-- Only if the repo has trust boundaries, secrets or users. If it already has a SECURITY.md or security doc, extend or link that instead. Draft from the code, then ask the human to correct it. Delete these hints. -->

## Trust boundaries

<!-- Where untrusted input enters, and where it is validated. Examples: network requests, uploaded files, mod or save files, serial input, CLI arguments, third-party callbacks. -->

| Boundary | Where it enters | Validated in |
|---|---|---|
| `<source>` | `<path>` | `<path>` |

## Secrets

- Stored in: `<env vars, secret manager, keychain, CI variables>`. Never in the repo.
- Loaded by: `<path>`. Other code receives values, not the loader.
- Never logged, printed or sent in error reports: `<list>`.
- Agents never read or change: `<.env files, production credentials, signing keys>`.

## Who may do what

<!-- The authentication and authorization model, if there is one. Delete the section if there isn't. -->

- Identity comes from: `<session, token, device key, OS user>`, checked in `<path>`.
- Permissions are checked in: `<path>`. Never inline in `<where they must not be>`.
- Roles or scopes: `<list, one line each>`.

## Rules

<!-- 3–8 lines the reviewers check. -->

- <rule, e.g. "every query on user data is scoped by owner", "firmware images are signature-checked before flashing">
