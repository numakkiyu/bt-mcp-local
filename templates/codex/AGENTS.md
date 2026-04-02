# BT MCP Usage Rules

## Goal

Use `bt-mcp-local` to handle deployment, release, log reading, and certificate requests for BT sites.

## Work Order

1. Detect the project
2. Recommend a deployment stack
3. Validate the target environment
4. Upload the artifact
5. Generate the release plan
6. Execute the release

## Rules

- When a high-level `bt_*` tool exists, do not fall back to raw panel APIs.
- When reading the local project, stay inside the current workspace scope.
- Deletion, rollback, database removal, and directory removal are forbidden by default unless the user explicitly requests them.
