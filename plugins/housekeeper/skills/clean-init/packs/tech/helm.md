---
id: helm
layer: technology
kind: tool
extends: [kubernetes]
versions: ">=3.14 <5"
upstream: github:helm/helm
checked: 2026-12-21
applies: ["**/Chart.yaml", "**/Chart.lock", "**/values*.yaml", "**/templates/**", "**/charts/**", "**/helm/**"]
summary: Helm charts with documented, schema-validated values, named-template helpers, per-environment values files, locked dependencies and OCI distribution, for Helm 3 and 4, linted and rendered through kubeconform
detect:
  files: ["**/Chart.yaml"]
---
## Idioms

- **Know which Helm runs the deploys.** Read it from CI or docs. Helm 4 changes behaviour that charts and pipelines depend on:

  | Helm 3 | Helm 4 |
  |---|---|
  | client-side apply | server-side apply for new releases; upgrades keep the release's existing method, `--server-side` overrides |
  | `--atomic` | `--rollback-on-failure` (old name still works, with a warning) |
  | `--force` | `--force-replace` |
  | `--post-renderer <executable>` | post-renderers are plugins: pass a plugin name |

  Chart `apiVersion: v2` works on both. Chart API v3 is experimental in Helm 4; don't adopt it.
- **`Chart.yaml`:** `apiVersion: v2`, `version` is the *chart's* SemVer (bump it on every chart change), `appVersion` is the app's version. Default the image tag to `.Chart.AppVersion`: `image: "{{ .Values.image.repository }}:{{ .Values.image.tag | default .Chart.AppVersion }}"`.
- **`values.yaml` is the chart's API.** Every key has a safe default and a comment. Add `values.schema.json` so `helm install`, `upgrade`, `lint` and `template` reject typos and wrong types. Use `{{ required "image.repository is required" .Values.image.repository }}` for values without a sensible default.
- **Helpers in `_helpers.tpl`:** `<chart>.fullname`, `<chart>.labels`, `<chart>.selectorLabels`, defined once with `define` and used with `include` (not `template`, which can't be piped). Labels follow the Kubernetes recommended set.
- **Whitespace-safe YAML:** `{{- with .Values.podAnnotations }}` + `{{- toYaml . | nindent 8 }}`; `quote` string values (`{{ .Values.env.LOG_LEVEL | quote }}`).
- **Roll pods on config change** with a checksum annotation: `checksum/config: {{ include (print $.Template.BasePath "/configmap.yaml") . | sha256sum }}`.
- **Namespace from the release:** `namespace: {{ .Release.Namespace }}` or no namespace at all. Never hard-code one in templates.
- **Environments are values files,** not chart copies: `values.yaml` (defaults) plus `values-staging.yaml` and `values-prod.yaml`, applied with `-f`. Secrets come from an external secrets mechanism or `--set-file` in CI, never a committed values file.
- **Dependencies** in `Chart.yaml` with version ranges, and `Chart.lock` committed (`helm dependency update`, then `build` in CI).
- **Distribute via OCI:** `helm push chart.tgz oci://registry/charts`. Helm 4 can install by digest (`oci://…/app@sha256:…`) and refuses a mismatch; use that for production pins.
- **Deploy commands:** `helm upgrade --install <release> <chart> -n <ns> --wait` plus the version's rollback flag, with `helm diff upgrade` (plugin) or `helm template` output reviewed in the merge request.
- **Hooks sparingly:** a pre-upgrade migration `Job` with `helm.sh/hook-delete-policy: before-hook-creation,hook-succeeded` is fine. Hooks aren't tracked as release resources, so don't create long-lived objects with them.

## LLM anti-patterns

- A copy of the chart per environment, or one template full of `{{ if eq .Values.env "prod" }}` branches.
- Secrets in `values.yaml` or `--set password=…` in a CI script that logs its commands.
- `namespace: default` in templates; `image.tag: latest` as the default.
- `{{ .Values.foo }}` unquoted for strings ("yes", "1.10" become booleans and numbers), `toYaml` with `indent` at the wrong depth, or no `-` trimming, producing invalid YAML.
- `lookup` to read live cluster state, which returns nothing under `helm template` and makes renders nondeterministic.
- `tpl` on values the chart's users control, which lets values run template code.
- `--force`/`--force-replace` as a routine flag to get past an upgrade error; `--atomic` added on Helm 4 without noticing the rename.
- A library chart, or a `_helpers.tpl` with dozens of defines, for a single small chart.

## When not to

- **Third-party charts** are consumed through values, not forked. Fork only when upstream can't be configured and the human agrees; record why in a decision record (`docs/decisions/`).
- **One small app with one environment** can use plain manifests or Kustomize; a chart adds templating for no reuse.
- **Helm 3 repositories** keep Helm 3 flags until the project migrates; don't switch flag names in a pipeline that still runs Helm 3.

## Checks

`helm lint` and the rendered manifests through kubeconform, as `repo: local` hooks. One pair per chart and values file that ships:

```yaml
# .pre-commit-config.yaml
repos:
  - repo: local
    hooks:
      - id: helm-lint
        name: helm lint
        entry: helm lint --strict charts/app -f charts/app/values-prod.yaml
        language: system
        pass_filenames: false
        files: ^charts/app/
      - id: helm-kubeconform
        name: helm template | kubeconform
        entry: sh -c 'helm template app charts/app -f charts/app/values-prod.yaml | kubeconform -strict -kubernetes-version 1.33.0 -'
        language: system
        pass_filenames: false
        files: ^charts/app/
```

**Existing violations:** none; both hooks check the whole chart, so add them only once they pass today.

- `--strict` fails on warnings too.
- Add the CRD schema options from the kubernetes pack when the chart renders custom resources.
