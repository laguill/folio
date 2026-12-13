# Security policy

Folio is a local-first desktop app. It has no account, no hosted backend and no telemetry. The
attack surface is the code running on your machine: document parsing, import and export, file
handling, and the dependency supply chain.

## Supported versions

Folio has no released version yet. Security fixes land on `main` only.

| Version | Supported |
|---|---|
| `main` | yes |
| tags and forks | no |

There are no backports to older commits.

## Reporting a vulnerability

Use GitHub private security advisories: open the **Security** tab of `laguill/folio` and choose
**Report a vulnerability**. The report stays private until a fix is published.

Do not open a public issue for a vulnerability.

Please include:

- the commit or version you tested;
- your operating system and version;
- the steps to reproduce, with a minimal file when a document triggers the problem;
- the impact you observed, and what you expected instead;
- any proof of concept, and whether you want to be credited.

## Scope

In scope:

- memory safety or denial of service triggered by a crafted document, image or PDF;
- path traversal, symlink or overwrite behaviour in import and export;
- unintended network access, given that the app should work offline;
- a compromised or malicious dependency reaching a release build;
- loss or silent corruption of a user's notes.

Out of scope:

- attacks that require an already compromised machine or physical access;
- vulnerabilities in third-party software the user installed separately;
- findings produced only by an automated scanner without a demonstrated impact.

## What to expect

- Acknowledgement within 7 days.
- An assessment within 14 days, with a fix plan or a reasoned decision not to fix.
- Credit in the release notes if you want it.
- No bug bounty: the project has no revenue and no budget to pay one.

## Disclosure

We coordinate with you. The advisory is published once a fix is available on `main`, and never
before you have had a reasonable chance to review the wording.
