---
id: terraform
layer: technology
kind: tool
versions: ">=1.6 <2.0"
upstream: endoflife:terraform
checked: 2026-12-21
applies: ["**/*.tf", "**/*.tfvars", "**/*.tftest.hcl", "**/.terraform.lock.hcl"]
summary: Terraform and OpenTofu with typed, validated variables, pinned providers and a committed lock file, remote locked state, for_each over count, moved/import/removed blocks for refactors and no provisioners, with fmt and tflint (SARIF)
detect:
  files: ["**/*.tf"]
  paths: ["**/*.tf"]
---
## Idioms

- **Check the version first.** Read `required_version` and the CI's Terraform (or OpenTofu) version, and use nothing newer:

  | Version | Worth using |
  |---|---|
  | 1.5 | `import` blocks (config-driven import), `check` blocks |
  | 1.6 | `terraform test` with `*.tftest.hcl` |
  | 1.7 | `removed` blocks (forget a resource without destroying it) |
  | 1.10 | ephemeral values and resources (never written to state or plan) |
  | 1.11 | write-only arguments (`password_wo`) for secrets the provider supports |

  OpenTofu forked at 1.6 and shares 1.6-era syntax; check its own docs for later features (it has state encryption; it lacks some Terraform-only ones). Don't mix the two binaries on one state.
- **Standard module layout:** `main.tf`, `variables.tf`, `outputs.tf`, `versions.tf` (with `required_version` and `required_providers`), a `README.md`. Root modules per environment or stack call shared modules in `modules/`.
- **Pin providers and modules.** `required_providers` with a pessimistic constraint (`version = "~> 6.4"`), and `.terraform.lock.hcl` committed; run `terraform init -upgrade` deliberately, in its own change. Registry modules use `version =`; git sources use `?ref=<tag or SHA>`.
- **Typed, documented, validated variables:**
  ```hcl
  variable "environment" {
    type        = string
    description = "Deployment environment."
    validation {
      condition     = contains(["dev", "staging", "prod"], var.environment)
      error_message = "environment must be dev, staging or prod."
    }
  }
  ```
  `sensitive = true` on secrets (it redacts output, but the value still lands in state, so use ephemeral or write-only where the version allows). `nullable = false` where null makes no sense.
- **`for_each` over maps or sets for collections,** keyed by a stable name. `count` only for "zero or one". `count` over a list readdresses every later item when one is removed.
- **Refactor without destroying:** a `moved` block when renaming a resource or moving it into a module, `import` blocks to adopt existing resources, `removed` blocks to stop managing one. Never hand-edit state or run `state rm` as a routine step.
- **Remote state with locking and encryption** (S3 with locking, GCS, azurerm, Terraform Cloud), one state per environment or stack. `terraform_remote_state` or explicit outputs/inputs between stacks, not hard-coded IDs.
- **Look things up instead of hard-coding:** `data` sources for AMIs, zones and account IDs; `locals` for derived names; provider `default_tags` (or equivalent) for tagging.
- **Plan in CI, apply the saved plan:** `terraform plan -out=tfplan` on the merge request, review, then `terraform apply tfplan` from the pipeline with OIDC credentials.

## LLM anti-patterns

- Providers without version constraints; `*.tfstate` committed to git while `.terraform.lock.hcl` is ignored.
- `count = length(var.names)` with `var.names[count.index]`; copy-pasted resource blocks instead of `for_each`.
- `variable "db_password" { default = "changeme" }`; secrets in `.tfvars` committed to git.
- `provisioner "local-exec"`/`remote-exec` and `null_resource` running scripts, instead of a provider resource, cloud-init or configuration management.
- `lifecycle { ignore_changes = all }` or `prevent_destroy` removed to make a plan go through.
- Untyped variables (`type = any` everywhere), giant `map(any)` inputs, and modules that just pass every argument through to one resource.
- `terraform apply -auto-approve` from a laptop as the documented process; `-target` used routinely.
- Renaming resources without `moved`, so the plan destroys and recreates production objects.

## When not to

- **Prototypes and sandboxes** may use local state and a single root module.
- **A thin wrapper module** for one resource is noise; call the resource directly until there's a second caller.
- **Terraform Cloud/Enterprise or Terragrunt projects** keep their own conventions for state, workspaces and DRY roots; follow the project's.

## Checks

`terraform fmt` and tflint, as `repo: local` hooks:

```yaml
# .pre-commit-config.yaml
repos:
  - repo: local
    hooks:
      - id: terraform-fmt
        name: terraform fmt
        entry: terraform fmt -check -recursive   # tofu fmt for OpenTofu
        language: system
        pass_filenames: false
        types: [terraform]
      - id: tflint
        name: tflint
        entry: tflint --recursive
        language: system
        pass_filenames: false
        types: [terraform]
```

**Existing violations:** none; tflint has no baseline, and it checks whole module directories, not changed files. A rule with a backlog is turned off in `.tflint.hcl` (`rule "<name>" { enabled = false }`) with a comment giving the count, plus a gap in `docs/architecture/gaps.md`; turn it back on when the backlog is fixed. `terraform fmt` has none: run `terraform fmt -recursive` once before adding the hook.

- tflint catches provider-specific mistakes (invalid instance types, deprecated arguments) and unused declarations. Enable the provider's ruleset in `.tflint.hcl` and run `tflint --init` once on each machine and in CI.
- `terraform validate` needs `terraform init` (providers, backend) and isn't a fast local check. Keep it in the pipeline, run with `-backend=false`.
