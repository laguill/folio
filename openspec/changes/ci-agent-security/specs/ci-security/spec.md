# Spec Delta

## Purpose

Defines the supply-chain and permission rules that keep Folio's GitHub Actions workflows from
handing repository secrets to untrusted code.

## ADDED Requirements

### Requirement: Third-party actions are pinned to a full commit SHA

Every `uses:` reference in a workflow SHALL name a 40-character commit SHA, with the human-readable
version kept in a trailing comment. Mutable tags such as `@v4` and branch names SHALL be rejected by
the repository check.

#### Scenario: Mutable tag in a workflow
- **WHEN** a workflow uses `actions/checkout@v4` instead of a commit SHA
- **THEN** `scripts/check-workflows.sh` exits non-zero and names the offending line

#### Scenario: Pinned action
- **WHEN** every `uses:` reference is a full commit SHA
- **THEN** the pinning check passes

### Requirement: Workflows use read-only default permissions

Each workflow SHALL declare an explicit top-level `permissions: contents: read` (or `permissions: {}`)
and SHALL grant write permissions only on the job that needs them.

#### Scenario: Workflow-level write permission
- **WHEN** a workflow sets `permissions: contents: write` at the workflow level
- **THEN** `scripts/check-workflows.sh` exits non-zero

### Requirement: Untrusted pull request code never reaches secrets

No workflow SHALL use `pull_request_target` or `workflow_run`. Pull request workflows SHALL run
without repository secrets. Release secrets SHALL be used only by the release workflow on `v*` tags
inside a `release` environment.

#### Scenario: Dangerous trigger
- **WHEN** a workflow adds `pull_request_target` or `workflow_run`
- **THEN** `scripts/check-workflows.sh` exits non-zero

#### Scenario: Release jobs
- **WHEN** the release workflow is inspected
- **THEN** its signing secrets appear only in the bundle job, and that job names the `release`
  environment

### Requirement: The workflow policy check runs in CI

The `web` CI job or a dedicated CI job SHALL run `scripts/check-workflows.sh` on every push and pull
request, so a policy violation fails before merge.

#### Scenario: Policy check in CI
- **WHEN** the CI workflow runs on a pull request
- **THEN** it executes `scripts/check-workflows.sh` and fails if the script fails
