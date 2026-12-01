# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

This repo's tracker is local markdown (`docs/agents/issue-tracker.md`), so a label is the value of the `Status:` line near the top of each ticket file under `.scratch/<feature-slug>/issues/`. There is no label to create or sync — just write the string.

| Label in mattpocock/skills | `Status:` value in our tracker | Meaning                                  |
| -------------------------- | ------------------------------ | ---------------------------------------- |
| `needs-triage`             | `needs-triage`                 | Maintainer needs to evaluate this issue  |
| `needs-info`               | `needs-info`                   | Waiting on reporter for more information |
| `ready-for-agent`          | `ready-for-agent`              | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `ready-for-human`              | Requires human implementation            |
| `wontfix`                  | `wontfix`                      | Will not be actioned                     |

Wayfinding tickets (`/wayfinder`) use the same line for their own two states, `claimed` and `resolved`; don't mix the two vocabularies on one file.

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding string from this table.

Edit the middle column if you ever want a different vocabulary.
