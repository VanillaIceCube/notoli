# Notoli setup

## 💻 Local development

Start the Docker development profile, migrate the local database and open `http://notoli.localhost:3000`. The backend listens on port 8000 by default. The Docker guide includes the environment file, database initialization and port overrides. For native development, use the backend and frontend guides. [Local Docker](../deploy/README.md#-local-development) · [Backend](../backend/README.md) · [Frontend](../frontend/README.md)

## 🧪 Verify locally

With the development profile running, open `http://notoli.localhost:3000` and confirm the app can reach its backend. For a native checkout, run the frontend suite from `frontend/` with `npm test` and the backend suite from the repository root with `uv run --locked --project backend python backend/manage.py test backend`. [Frontend checks](../frontend/README.md) · [Backend checks](../backend/README.md)

From the repository root, run `python deploy/production/build_bundle.py --check-parity` to check the generated release files. The template lists the shared CI validator commands for an app checkout. [Shared validator commands](https://github.com/VanillaIceCube/fullstack-template/blob/main/docs/SETUP.md#shared-validator-commands)

## ⚙️ Repository settings

Notoli uses the FullStackTemplate application baseline for Actions permissions, native issue tracking and workflow-based CodeQL. When restoring settings, use that checklist and compare it with this repo's workflows and Dependabot configuration. [Application baseline](https://github.com/VanillaIceCube/fullstack-template/blob/main/docs/SETUP.md#-github-settings) · [Dependabot configuration](../.github/dependabot.yml) · [Ticket fields](TICKETS.md)

### Reviewer credentials

This repo owns the **Notoli · AI Reviewers** project. Set `OPENAI_REVIEWERS_PROJECT_ID` to its project ID. Keep the three reviewers’ private keys and OpenAI keys in both this repo’s Actions and Dependabot secret stores. The template lists the exact variable names, secrets and reviewer permissions. [Reviewer identities](https://github.com/VanillaIceCube/fullstack-template/blob/main/docs/SETUP.md#reviewer-identities)

### Application credentials

Keep local Django settings in the ignored `backend/.env` for native runs or `deploy/.env` for Docker. The deployed app owns its signing key, email delivery configuration and MCP issuer. Configure production client registration and owner consent separately from an app release. [Backend settings](../backend/README.md) · [MCP configuration](../backend/apps/mcp/README.md)

Configure the production SSH identity, host fingerprint, environment and readiness probes using this application's release guide. Production promotion uses `env-prod`. [Production setup](../deploy/README.md#production-configuration)

### Main branch required checks

Protect `main` with reviewed pull requests and resolved review threads. The app's CI publishes individual lint, test, security and reviewer checks. Require the named CodeQL scope and analyzer jobs. A standalone `CodeQL` check can stay pending when no analyzer is in scope. Distinguish the read-only `Auto Merge` job from the `Dependabot Policy` follow-up. Compare emitted names and successful reviewer results on the current head before changing the ruleset. [Local CI jobs](../.github/workflows/ci-orchestrator.yml) · [Application ruleset and activation sequence](https://github.com/VanillaIceCube/fullstack-template/blob/main/docs/SETUP.md#main-branch-required-checks)

After changing reviewer settings, verify a same-repository PR and a Dependabot PR independently. Confirm that the three native verdicts and required checks belong to the current head. After an authorized deployment, check the public probes and MCP discovery against Notoli’s issuer and resource URLs. [Pipeline triggers](WORKFLOWS.md)
