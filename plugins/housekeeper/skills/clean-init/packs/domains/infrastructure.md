---
id: infrastructure
layer: domain
summary: Code-defined, reproducible infrastructure and delivery - modules versus environments, idempotent runs, least privilege, plan before apply and no hand-made drift
applies: ["**/*.tf", "**/terraform/**", "**/infra/**", "**/deploy/**", "**/k8s/**", "**/kubernetes/**", "**/helm/**", "**/charts/**", "**/ansible/**", "**/playbooks/**", "**/roles/**", ".github/workflows/**", ".gitlab-ci.yml"]
detect:
  paths: ["**/*.tf", "**/Chart.yaml", "**/kustomization.yaml", "**/kustomization.yml", "**/ansible.cfg", "**/roles/*/tasks/main.yml", "**/roles/*/tasks/main.yaml"]
---
## Priorities

- **Everything that runs is in code.** A resource, a setting or a secret's *location* that exists only because someone clicked it, or ran a command once, is drift. New infrastructure is added to code first. A hotfix made by hand is written back into code in the same change, or reverted.
- **Reusable modules, thin environments.**
  - Shared shape lives once: a Terraform module, a Helm chart, a Kustomize base, an Ansible role, a reusable workflow or CI component.
  - Each environment (dev, staging, prod) is a small layer of *values* on top: a `.tfvars` file or root module, a values file, an overlay, `group_vars`. Environments differ in values, never in copied logic.
  - Don't fork a module to change one setting; add an input with a safe default.
- **Idempotent and convergent.** Running the same code twice changes nothing the second time. No "create" steps that fail when the thing exists, no shell commands without a guard (`creates:`, `when:`, `count`), no imperative `kubectl`/`aws` calls that the declarative tool doesn't know about.
- **See the change before making it.** `terraform plan`, `helm diff`, `kubectl diff`, `ansible-playbook --check --diff`. Pipelines show the plan on the merge request and apply exactly that plan after approval. Production applies are never a side effect of an unrelated job.
- **Least privilege, short-lived credentials.**
  - CI authenticates to clouds with OIDC federation (GitHub Actions `id-token: write`, GitLab `id_tokens`) and a role scoped to the job, not long-lived access keys stored as secrets.
  - Service accounts, IAM roles and Kubernetes RBAC grant what the workload uses, named per workload. No `*` actions, no cluster-admin for apps.
- **Pinned and reproducible.** Images by tag *and* digest where it matters, providers and charts with version constraints plus a committed lock file, actions and components by SHA. "Latest" means a different system on every run.
- **State and secrets are infrastructure too.** Terraform state lives in a locked remote backend with encryption, never in git. Secrets come from a secret manager or an encrypted mechanism the project already uses; code references them by name.
- **Blast radius is a design input.** Split state and pipelines so one change can't touch every environment. Production is a separate state, workspace, namespace or account, applied by its own job.

## Structure

- **Modules:** reusable units with inputs and outputs: Terraform or OpenTofu modules, Helm charts, Kustomize bases, Ansible roles, Pulumi components. Each encodes the shape of one thing.
- **Environments/stacks:** one root per environment or account (dev, staging, prod): root modules with `.tfvars`, values files, overlays, inventories, Pulumi stacks. They pick modules and set values, with no copied logic.
- **Pipelines:** CI/CD workflows that lint, plan, show the diff, apply after approval and deploy. Shared steps live once, as reusable workflows or templates.
- **Policies:** guardrails checked before apply: OPA or Conftest, Sentinel, Kyverno, Checkov rules, IAM boundaries, required tags.

What may depend on what:
- Environments use modules. Modules never reference a specific environment.
- Pipelines run environments and enforce policies. Policies read plans and manifests and change nothing.
- Values shared between stacks flow through explicit outputs, data sources or remote state, not hard-coded IDs.

Finding them:
- Look for `*.tf` with `.terraform.lock.hcl`, `Chart.yaml`, `kustomization.yaml`, `ansible.cfg` with `roles/`, `Pulumi.yaml`.
- Then the CI folder (`.github/workflows/`, `.gitlab-ci.yml`, `Jenkinsfile`).
- Folder names (`modules/`, `envs/`, `live/`, `stacks/`, `overlays/`) usually show the split.

The code wins: if the project is organised differently, describe what it does.

## Relax

- **A single small service** doesn't need modules, overlays and per-environment pipelines. One Dockerfile, one workflow and one set of manifests is the right shape until a second environment or service appears.
- **Throwaway sandboxes** and local dev setups (a `compose.yaml` for laptops) don't need remote state, OIDC or approvals.
- **No abstraction for one caller.** A Terraform module wrapping a single resource with every argument passed through adds nothing; neither does a Helm library chart used by one chart.
- **Application-code layers don't apply here.** There are no services or repositories in a Terraform root; the layering is modules versus environments.

## LLM anti-patterns

- **Copy-pasted environments:** `prod/` as a copy of `staging/` with edits, instead of one module and two sets of values. The next fix lands in one copy only.
- **Imperative steps inside declarative tools:** `local-exec`/`null_resource` running `kubectl apply` or `aws` CLI calls, Ansible `shell: helm install …` without a guard, a CI job that `kubectl apply`s alongside Helm.
- **Secrets inline:** passwords as variable defaults, tokens in values files, base64 in a `Secret` manifest committed to git, credentials printed in CI logs.
- **Admin by default:** `AdministratorAccess`, `"Action": "*"`, `cluster-admin` bindings, `privileged: true`, `permissions: write-all`, added "to make it work".
- **Unpinned everything:** `image: app:latest`, `uses: some/action@main`, providers and charts without version constraints, lock files in `.gitignore`.
- **Hard-coded environment facts:** account IDs, regions, cluster names and hostnames inlined in modules instead of passed as inputs.
- **Ignoring drift instead of fixing it:** `lifecycle { ignore_changes = all }`, `--force` flags, or deleting state entries to make a plan quiet.
- **Applying from a laptop** as the documented process, with no plan review and no audit trail.
