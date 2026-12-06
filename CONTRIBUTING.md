# Contributing

Thanks for helping. Bug reports, fixes and documentation improvements are welcome.

## Report a bug

Open an issue at https://github.com/apidly-ltd/n8n-nodes-apidly/issues using the bug report form: what you ran, what you expected, what happened. Remove API keys and personal data. Security problems go to hello@apidly.com; see the [security policy](https://github.com/apidly-ltd/n8n-nodes-apidly/security/policy).

## Propose a change

Open an issue first for anything bigger than a small fix. Then fork, branch and open a pull request. Tests are offline and never need an API key; the README lists the commands. Use only calls that exist in the public API (https://apidly.com/docs/api-reference).

By contributing you agree your work is licensed under the license of this repository.

## Releasing

Publishing to npm is automated: publishing a GitHub release runs `.github/workflows/release.yml`, which checks that the tag
matches the version in `package.json`, lints, builds, tests and publishes with trusted publishing (OIDC, no stored token, with
provenance). Maintainer checklist: bump the version and the changelog, merge to `main`, then publish a GitHub release tagged `vX.Y.Z`.
