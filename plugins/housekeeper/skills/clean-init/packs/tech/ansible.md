---
id: ansible
layer: technology
kind: tool
versions: ">=2.16 <3"
upstream: endoflife:ansible-core
checked: 2026-12-21
applies: ["**/playbooks/**", "**/roles/**", "**/inventory/**", "**/inventories/**", "**/group_vars/**", "**/host_vars/**", "**/site.yml", "**/ansible.cfg", "**/requirements.yml", "**/collections/requirements.yml"]
summary: Idempotent Ansible with FQCN modules over shell, role defaults versus vars, pinned collections, vaulted secrets with no_log, handlers and check-mode support, including ansible-core 2.19 templating rules, with ansible-lint (SARIF)
detect:
  files: ["**/ansible.cfg"]
  paths: ["**/roles/*/tasks/main.yml", "**/roles/*/tasks/main.yaml", "**/playbooks/*.yml", "**/playbooks/*.yaml"]
---
## Idioms

- **Know the ansible-core version.** 2.19 changed templating, and playbooks written for older versions can fail:
  - Conditionals must evaluate to a boolean: `when: result.stdout | length > 0`, not `when: result.stdout`.
  - No `{{ }}` inside `when:`, `until:` or `failed_when:`; they're already expressions.
  - Only trusted sources (playbooks, vars files) are templated; strings from module results aren't. Native types are the only mode.
  - `async_status` results use the `started`/`finished` tests, not booleans.

  Write to the version the project runs; on 2.19 and later, follow the porting guide's rules even when an older idiom would "work".
- **Fully qualified module names:** `ansible.builtin.copy`, `ansible.builtin.template`, `community.general.ufw`. Short names can resolve to a different collection's module.
- **A module, not `shell`.** `ansible.builtin.package`, `service`, `user`, `lineinfile`, `get_url`, `unarchive` are idempotent and support check mode. When `command`/`shell` is unavoidable, make it idempotent: `creates:`/`removes:`, or `changed_when:` plus `failed_when:` based on the output.
- **Idempotence is the test:** a second run reports `changed=0`. Restarts happen through `notify:` and handlers, which run once at the end, not through unconditional `service: state=restarted` tasks.
- **Roles with clear variable layers.** `defaults/main.yml` holds every overridable variable with a safe default, prefixed with the role name (`nginx_worker_processes`). `vars/main.yml` holds internal constants only. Environment differences go in `group_vars/<group>/` and `host_vars/`, not in role copies.
- **Pin dependencies.** `collections/requirements.yml` and `roles/requirements.yml` with versions, installed with `ansible-galaxy install -r`. An `ansible.cfg` in the repo sets `roles_path`, `collections_path` and the inventory.
- **Secrets:** Ansible Vault for encrypted vars files (`group_vars/prod/vault.yml`, referenced from a plain `vars.yml`), or a secrets-manager lookup. `no_log: true` on every task that handles a secret.
- **Check mode and diffs:** tasks support `--check --diff`; mark tasks that can't with `check_mode: false` deliberately. CI runs a check-mode pass against a staging inventory before apply.
- **`loop:`** instead of `with_items`/`with_dict`; `ansible.builtin.template` with `validate:` for config files (`validate: nginx -t -c %s`).
- **Least privilege:** `become: true` on the tasks or plays that need root, not globally in `ansible.cfg`.
- **Role tests with Molecule** for shared roles.

## LLM anti-patterns

- `shell: apt-get install -y nginx`, `shell: systemctl restart app` and `command: mkdir -p` where a module exists.
- `shell`/`command` tasks without `creates`/`changed_when`, which report "changed" on every run.
- Short module names (`copy:`, `yum:`) and `with_items` in new code.
- `when: "{{ enabled }}"` or `when: result.stdout` (a string) on ansible-core 2.19+.
- Passwords in plain `group_vars`; secret tasks without `no_log`; `ansible_become_pass` in inventory.
- `ignore_errors: true` to get past a failing task; `become: true` set globally.
- Copied roles per environment instead of `group_vars`; unprefixed role variables that collide across roles.
- `galaxy install` without versions; `latest` package states in production plays.

## When not to

- **One-off ad-hoc commands** (`ansible all -m ping`) and bootstrap scripts don't need roles.
- **Image-based infrastructure** (containers, baked AMIs) may not need Ansible at runtime at all; don't add it to configure what the image already contains.
- **Vendor-provided collections** are used as published; fix issues upstream rather than forking roles into the repo.

## Checks

ansible-lint, from its official pre-commit repo. It checks FQCN, idempotence smells, risky shell usage, YAML style and the 2.19 rules. The syntax check is a `repo: local` hook:

```yaml
# .pre-commit-config.yaml
repos:
  - repo: https://github.com/ansible/ansible-lint
    rev: v26.11.1
    hooks:
      - id: ansible-lint
  - repo: local
    hooks:
      - id: ansible-syntax
        name: ansible-playbook --syntax-check
        entry: ansible-playbook --syntax-check site.yml
        language: system
        pass_filenames: false
        types: [yaml]
```

**Existing violations:** ansible-lint's native ignore file. `ansible-lint --generate-ignore` writes `.ansible-lint-ignore` with one `<file> <rule>` line per existing violation; commit it, and delete lines as they're fixed. The syntax check has none: it must pass today.

- Set the strictness in `.ansible-lint` (`profile: production`, or `basic` to start lower).
- The hook lints the whole project (it passes no file names). Install the project's collections first (`ansible-galaxy install -r collections/requirements.yml`), or module checks report missing modules.
- `--generate-ignore` overwrites the file. Regenerate it only on purpose, and review the diff.
