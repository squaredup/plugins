Track how your organization uses [Claude Enterprise](https://claude.com/enterprise): what it costs, which models and products use tokens, who is active in chat, Claude Code and Cowork, which connectors, skills and projects people rely on, and who is close to their spend limit. Data comes from the Anthropic [Claude Enterprise Analytics API](https://platform.claude.com/docs/en/manage-claude/analytics-api), the [Usage and Cost Analytics API](https://platform.claude.com/docs/en/manage-claude/usage-cost-analytics-api), [user management](https://platform.claude.com/docs/en/manage-claude/user-management) and the [Spend Limits API](https://platform.claude.com/docs/en/manage-claude/spend-limits-api).

> ⚠️ For **Claude Enterprise** organizations on claude.ai. For a Claude Console (Claude Platform) organization, use the **Claude Console** plugin instead: Console Admin API keys (`sk-ant-admin…`) don't work here.

## Before you start

- Only the organization's **primary owner** can turn on the Analytics API and create the key this plugin needs.
- Cost, token usage and spend limits apply to **usage-based** Enterprise plans. On a **seat-based** plan they cover usage credits only, and the spend limit data needs usage credits turned on in [Organization settings → Usage](https://claude.ai/admin-settings/usage).

## Setup

1. Sign in to [claude.ai](https://claude.ai) as the primary owner.
2. Open [**Organization settings → API**](https://claude.ai/admin-settings/api-access) and turn on the **Analytics API** toggle.
3. In the **Keys** section, click **Create key**, give it a name, and select these scopes:
    - **read:analytics**: cost, token usage and all adoption data. Required.
    - **read:members**: members, invites and custom roles.
    - **read:rbac_groups**: groups and their members.
    - **read:spend_limits**: spend limits and increase requests.
4. Click **Create**, then copy the key. It's only shown once.
5. In SquaredUp, paste the key into **Admin API key**.

## Configuration fields

| Field | What it is | Where to find it | Required |
| ----- | ---------- | ---------------- | -------- |
| **Admin API key** | A Claude Enterprise Admin API key with the scopes listed in Setup. | claude.ai [**Organization settings → API**](https://claude.ai/admin-settings/api-access). | Yes |

On save, the plugin checks that the key can read analytics, members, groups and spend limits, one check per scope. A failed check names the scope or setting to fix. The data source still saves, but streams that need the missing scope return errors until you fix it.

## What this plugin monitors

- **Cost**: spend by day, model, product, member and group, at discounted and list price.
- **Token usage**: input, output, cache read and cache write tokens, requests and web searches, with the same breakdowns as cost.
- **Adoption**: daily, weekly and monthly active users per product, seat adoption, and per-member activity across chat, Claude Code (sessions, commits, pull requests, lines of code, edit acceptance), Cowork, Claude in Office, Claude Design and Claude in Slack.
- **Connectors, skills, plugins, projects and artifacts**: which ones people use, and how much.
- **Spend limits**: each member's monthly limit, spend so far and where the limit comes from, plus requests for a higher limit.
- **People**: members, pending invites, groups, group membership and custom roles.

The out-of-the-box dashboards are **Overview**, **Adoption** and **Spend Limits**, plus a **Member** and a **Group** perspective.

## Data streams

- **Cost**: spend over the timeframe (up to this year), by day, hour or the whole range, broken down by model, product, member, group, context window, speed, cost type or token type. Organization-wide, or filtered to members or groups.
- **Token Usage**: tokens, requests and web searches, with the same breakdowns and filters as **Cost**.
- **Activity Summary**: one row per day with active users (overall and per product), assigned seats, adoption rates and pending invites. Organization-wide or for a group.
- **Member Activity**: one row per member, totalled over the timeframe, for chat, Claude Code, Cowork, Office, Design, Slack, web search, connectors and skills. Organization-wide, or filtered to members or groups.
- **Project Usage**: users, messages and sessions per project, for projects or classic projects.
- **Connector Usage**: users, read and write calls, and conversations or sessions per product, for each connector. Can be broken down by member, group or product, and filtered to members or groups.
- **Skill Usage**: users, invocations, enables and sessions per product, for each skill. Can be broken down and filtered like **Connector Usage**.
- **Plugin Usage**: users, invocations, installs and sessions, for each Claude Code or Cowork plugin. Can be broken down and filtered like **Connector Usage**.
- **Artifact Activity**: artifacts created by type and sharing, for the most recent complete day.
- **Spend Limits**: each member's effective limit, spend this period, percentage used, and whether the limit is set for the member, their group, their seat tier or the organization.
- **Spend Limit Requests**: requests for a higher spend limit, filtered by status, with the member's current limit and spend for pending requests.
- **Members**: everyone in the organization, with email, role and date added.
- **Invites**: invitations filtered by status, with role and expiry.
- **Groups**: groups, their source (claude.ai or SCIM) and how many custom roles they carry.
- **Group Members**: the members of the selected groups.
- **Custom Roles**: the organization's custom roles.

## What gets indexed

| Object type | API source | Represents |
| ----------- | ---------- | ---------- |
| **Member** | `GET /v1/organizations/users` | A person in the organization. Skipped without the **read:members** scope. |
| **Group** | `GET /v1/organizations/rbac_groups` | A group that grants custom roles to its members. Skipped without the **read:rbac_groups** scope. |

## Known limitations

- **Long cost and usage timeframes take several requests.** The API returns at most 31 days per request, so **This quarter**, **Last quarter** and **This year** are read one 31-day window after another. These can take longer than a tile allows, in which case the tile shows the windows it read with a warning; caching the stream returns them all. With **Whole range** buckets you get one row per window, which tiles add up. Data from before 1 January 2026 isn't available.
- **Cost and usage data lags.** It usually arrives within 4 hours and can take up to 24. Recent values can still change, so use your invoice for billed amounts.
- **Adoption data is daily, with a one-day lag.** Each day's figures usually arrive around 13:00 UTC the next day, so adoption streams start at **Last 7 days**. The first day or two of **This month** can return an error until the first day's data lands.
- **Chat and Cowork unified.** Members using Chat and Cowork unified have their chat and Cowork activity reported separately. **Member Activity** adds both back together, so its chat and Cowork figures cover both.
- **Customer-managed encryption keys.** With CMEK, Claude Code lines of code and commits can read as zero, and pull requests and slash-command skill uses can be undercounted.
- **Claude Code through Amazon Bedrock** isn't included in the adoption data.
- **Large organizations.** Tiles read about 12 seconds of pages. Breaking cost or usage down by member with hourly buckets over a long timeframe can exceed that and show partial data with a warning. Use daily or whole-range buckets, or cache the stream.
- **Rate limits.** The Analytics API allows 60 requests per minute and the Spend Limits API 60, per organization. The member and group endpoints allow 100. Dashboards with many tiles share these limits with any other tools using the same organization.
- **Not yet verified against a live organization.** This plugin was built from Anthropic's API documentation and hasn't been run against a real Claude Enterprise organization yet. Please report anything that doesn't match what you see in claude.ai.
