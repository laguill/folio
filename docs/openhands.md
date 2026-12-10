# OpenHands Agent Canvas

The free factory floor. Agent Canvas runs agents in a Docker sandbox, can drive OpenCode through
ACP, and can trigger work from GitHub, Slack or a schedule.

## Run it

```bash
scripts/openhands.sh up
```

Open http://127.0.0.1:8000/canvas.

The container:

- listens on loopback only, never on the LAN;
- stores its state in the `openhands-state` volume;
- mounts only `~/openhands-projects` at `/projects`;
- keeps the workspace separate from the vault and the main checkout.

## First conversation

1. Choose **OpenCode** as the agent.
2. Keep the local backend.
3. Leave credentials empty to use OpenCode Zen free models, or add your own key later.
4. Select the project folder `/projects/folio`.
5. Ask it to read `AGENTS.md`, `docs/constitution.md` and `docs/factory.md` before touching code.

OpenCode runs through ACP. The agent keeps its own tools and model; Agent Canvas only drives the
conversation and the automation.

## Rules

- One task per conversation. Start from an OpenSpec change when the work is not trivial.
- Run the checks from `docs/factory.md` before opening a pull request.
- Push a branch and open a PR. Do not leave work uncommitted in the container.
- Never put API keys in the repo. Use Settings → Secrets or the OpenCode login.
- Keep the workspace directory dedicated. Do not mount the vault or the whole `03-Workspace`.

## Automations

Start manual. Once the loop is stable, add a GitHub automation that watches issues labelled
`agent` and opens a pull request with the OpenSpec change attached. Keep the same CI gates.

## Stop

```bash
scripts/openhands.sh down
```

The state volume survives, so conversations and settings come back on the next `up`.
