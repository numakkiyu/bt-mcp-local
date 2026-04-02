# BT MCP Usage Rules

## Scope

This repository uses `bt-mcp-local` to provide deployment and operations capabilities for the BT panel.

When working with BT sites, releases, certificates, or runtime setup, prefer MCP tools and avoid constructing raw panel API calls directly.

## Standard Flow

1. `bt_get_panel_info`
2. `bt_detect_project_type`
3. `bt_recommend_stack`
4. `bt_validate_deploy_target`
5. `bt_upload_artifact`
6. `bt_deploy_plan`
7. `bt_deploy_release`
8. `bt_issue_ssl_certificate`

## Constraints

- Do not call high-risk tools such as delete or rollback without explicit user confirmation.
- When reading the local project, only access files inside workspace roots.
- When a production issue is suspected, check `bt_list_deployments`, `bt_tail_logs`, and `bt_read_remote_file` first instead of rolling back directly.
