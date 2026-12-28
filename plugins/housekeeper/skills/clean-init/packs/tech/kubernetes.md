---
id: kubernetes
layer: technology
kind: tool
versions: ">=1.33 <2.0"
upstream: endoflife:kubernetes
checked: 2026-12-21
applies: ["**/k8s/**", "**/kubernetes/**", "**/manifests/**", "**/kustomization.yaml", "**/kustomization.yml", "**/base/**", "**/overlays/**"]
summary: Kubernetes manifests with Kustomize bases and overlays, requests and probes, restricted security contexts, per-workload service accounts, native sidecars and safe rollouts, validated with kubeconform
detect:
  files: ["**/*.yaml", "**/*.yml"]
  contains: ["apiversion: apps/v1", "apiversion: batch/v1", "kind: kustomization"]
---
## Idioms

- **Target the cluster's version.** Read it from the project (cluster config, CI, docs) and use only APIs served by it. Native sidecar containers are stable from 1.33. Validate against that version, not the newest.
- **Kustomize bases and overlays** (built into `kubectl apply -k`), or Helm, as the project already does: one `base/` with the workload, `overlays/<env>/` with patches for replicas, resources, images and config. Use `images:` in the overlay to set tags, and `configMapGenerator`/`secretGenerator` so a config change gets a new name and rolls the pods.
- **Recommended labels** on every object: `app.kubernetes.io/name`, `/instance`, `/version`, `/component`, `/part-of`, `/managed-by`. Selectors use the stable subset (`name`, `instance`); never put `version` in a Deployment selector, because selectors are immutable.
- **Resources on every container.** CPU and memory *requests* (scheduling), and a memory *limit* (usually equal to the request). CPU limits throttle; set them only where the project's policy requires it. Put a `LimitRange` on namespaces as a backstop.
- **Three different probes.**
  - `readinessProbe`: can this pod take traffic now? It may check the app's own readiness, not its dependencies' health.
  - `livenessProbe`: is the process wedged? Keep it cheap and dependency-free, or a database outage restarts every pod.
  - `startupProbe` for slow starters, instead of a large `initialDelaySeconds` on liveness.
- **Restricted security context**, matching the Pod Security Standards `restricted` profile (enforce it with namespace labels `pod-security.kubernetes.io/enforce: restricted`):
  ```yaml
  securityContext:            # pod
    runAsNonRoot: true
    seccompProfile: { type: RuntimeDefault }
  containers:
    - securityContext:
        allowPrivilegeEscalation: false
        readOnlyRootFilesystem: true   # add emptyDir mounts for /tmp and caches
        capabilities: { drop: ["ALL"] }
  ```
- **One ServiceAccount per workload**, with `automountServiceAccountToken: false` unless the app calls the API, and a namespaced `Role`, not a `ClusterRole`, for what it needs.
- **Native sidecars:** a helper that must run alongside the app (proxy, log shipper) is an `initContainers` entry with `restartPolicy: Always`. It starts before and stops after the app container, so Jobs complete and shutdown order is right.
- **Graceful rollouts.** `strategy.rollingUpdate` with `maxUnavailable: 0` for user-facing services, `replicas: 2+`, a `PodDisruptionBudget`, and `topologySpreadConstraints` across zones or nodes. The app handles `SIGTERM`; a short `preStop` sleep covers endpoint propagation, within `terminationGracePeriodSeconds`.
- **Config and secrets by reference.** `envFrom`/`valueFrom` a ConfigMap or Secret; the Secret itself comes from an external secrets operator, Sealed Secrets or SOPS, never a committed base64 manifest.
- **Images by immutable tag or digest,** `imagePullPolicy: IfNotPresent`. Mutable tags make rollbacks lie.
- **NetworkPolicies** where the cluster enforces them: a default-deny per namespace, then explicit allows.

## LLM anti-patterns

- `image: app:latest` with `imagePullPolicy: Always`; no resource requests; a liveness probe that calls the database.
- `kind: Secret` with base64 values committed to git.
- `privileged: true`, `hostNetwork: true`, `runAsUser: 0`, or `capabilities: add: [SYS_ADMIN]` to make something work.
- `ClusterRoleBinding` to `cluster-admin` for an application's service account.
- A full copy of every manifest per environment instead of overlays; environment differences hidden in `sed` steps in CI.
- Deprecated or removed APIs (`extensions/v1beta1`, `policy/v1beta1` PodSecurityPolicy) copied from old examples.
- Sidecars written as a second regular container with sleep loops, so Jobs never finish.
- `kubectl apply` of hand-edited live objects (`kubectl edit` in production) as the change process.

## When not to

- **Local clusters** (kind, minikube, k3d) for development don't need PDBs, spread constraints or network policies.
- **Third-party manifests** installed as-is (an operator's release YAML) aren't rewritten to these rules; patch them through an overlay where you must.
- **Batch Jobs** don't need readiness probes or PDBs; they need `backoffLimit`, `activeDeadlineSeconds` and `ttlSecondsAfterFinished`.

## Checks

kubeconform has no official pre-commit hook; run it as a `repo: local` hook. It validates manifests against the schemas of the target Kubernetes version. Pass the project's version; `-strict` rejects unknown fields:

```yaml
# .pre-commit-config.yaml
repos:
  - repo: local
    hooks:
      - id: kubeconform
        name: kubeconform
        entry: kubeconform -strict -summary -kubernetes-version 1.33.0 -ignore-missing-schemas
        language: system
        files: ^k8s/.*\.ya?ml$
```

**Existing violations:** none; kubeconform has no baseline, and pre-commit passes it the changed manifests only. When a file you touched fails, fix the lines you changed, add a gap to `docs/architecture/gaps.md` for the rest, and ask the human how to proceed.

- Point `files` at the manifest directory. For Kustomize, validate the rendered overlay instead: `entry: sh -c 'kubectl kustomize overlays/prod | kubeconform -strict -kubernetes-version 1.33.0 -'` with `pass_filenames: false`, one hook per overlay that ships.
- CRDs (cert-manager, Argo, Prometheus) need schemas: add `-schema-location default -schema-location 'https://raw.githubusercontent.com/datreeio/CRDs-catalog/main/{{.Group}}/{{.ResourceKind}}_{{.ResourceAPIVersion}}.json'` instead of skipping them.
- kubeconform checks structure, not policy. Security rules (probes, security contexts) are enforced by the cluster's Pod Security admission or a policy engine the project already runs.
