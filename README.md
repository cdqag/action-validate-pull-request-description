# action-validate-pull-request-checklist

![GitHub License](https://img.shields.io/github/license/cdqag/action-validate-pull-request-checklist)
![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/cdqag/action-validate-pull-request-checklist/release.yaml?branch=master)
![GitHub Release](https://img.shields.io/github/v/release/cdqag/action-validate-pull-request-checklist)
![GitHub file size in bytes](https://img.shields.io/github/size/cdqag/action-validate-pull-request-checklist/dist%2Fmain.js?branch=v1)

Validate if the checklist in a pull request description follows the rules defined via `pull_request_template.md`.

```yaml
on:
  pull_request:
    types: [opened, edited, synchronize, reopened]

permissions:
  contents: read
  pull-requests: read

jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: cdqag/action-validate-pull-request-checklist@v1
```

## Inputs

| Input | Default | Description |
| --- | --- | --- |
| `required-marker` | `**REQUIRED**` | Checklist points starting with this marker must be checked with `[x]`. |
| `github-token` | `${{ github.token }}` | Needs `pull-requests:read` and `contents:read`. |
| `template-path` | `.github/pull_request_template.md` | Template path, read from the repository's **default branch**. |

## Rules

* Outside of a pull request the action only emits a warning.
* The template is the source of truth. Sections (headings) from the template must be the first ones in the description, in the same order. New sections can be added after them.
* A section containing `<!-- MANDATORY -->` in the template cannot be empty (HTML comments don't count as content).
* Every checklist point from the template must be present. Those starting with the required marker must be marked exactly `[x]`; `[X]`, `[s]`, `[ ]` fail.
* Checklist points can use `-`, `*`, `+` or ordered (`1.`, `1)`) markers. Points inside fenced or indented (4 spaces / tab) code blocks are ignored; a 4-space indent inside a list is a nested point, not code.
* HTML comments can be removed from the description.

## Examples

All examples use this template (`.github/pull_request_template.md` on the default branch):

```markdown
## Description

<!-- MANDATORY -->
<!-- Provide a brief description of the changes in this PR -->

## Related Issues

**Jira Ticket:** <!-- https://example.org/DEV-00000 -->

# Checklist

* [ ] **REQUIRED** This will be required
* [ ] And this will be not
```

### Passing description

Comments are removed, the mandatory section is filled, the required point is `[x]`, the other one is skipped with `[s]`. An extra section after the template ones is fine.

```markdown
## Description

Adds magic link login.

## Related Issues

**Jira Ticket:** https://example.org/DEV-123

# Checklist

* [x] **REQUIRED** This will be required
* [s] And this will be not

## Notes

Anything else.
```

### Failing descriptions

| Description differs from the passing one by | Result |
| --- | --- |
| `## Description` has no text (or only a comment) | `section "Description" is mandatory and cannot be empty.` |
| `* [ ] **REQUIRED** This will be required` | `... is required and must be checked with [x].` |
| `* [X] **REQUIRED** ...` or `* [s] **REQUIRED** ...` | Same as above, only lowercase `[x]` is accepted. |
| `## Related Issues` section removed | `Expected heading "## Related Issues" ...` |
| A new section placed before `## Description` | Same as above, template sections must come first, in order. |
| `* [ ] And this will be not` removed | `Checklist point "And this will be not" ... is missing.` |

### Custom marker

```yaml
- uses: cdqag/action-validate-pull-request-checklist@v1
  with:
    required-marker: '#FOO#'
    template-path: .github/PULL_REQUEST_TEMPLATE/default.md
```

With this setup `* [ ] #FOO# Foo` fails validation, while `* [x] #FOO# Foo` passes.

## Outputs

_None_

## About Creator

![CDQ Logo](https://www.cdq.com/themes/custom/gavias_nonid/logo.svg)

This action has been created and is maitained by [CDQ - Data Quality Solutions &amp; Services for Master Data](https://www.cdq.com/).

## License

This project is licensed under the Apache-2.0 License. See the [LICENSE](LICENSE) file for details.
