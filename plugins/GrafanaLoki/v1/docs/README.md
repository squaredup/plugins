Search, chart and alert on the logs in [Grafana Loki](https://grafana.com/oss/loki/) in SquaredUp, using the [Loki HTTP API](https://grafana.com/docs/loki/latest/reference/loki-http-api/). It works with self-hosted Loki and with [Grafana Cloud Logs](https://grafana.com/products/cloud/logs/).

## Setup

### 1. Choose how SquaredUp reaches Loki

This plugin runs either in the SquaredUp cloud or through a relay agent on your own network:

- **Cloud**: SquaredUp connects to Loki directly. Use this for Grafana Cloud Logs, or a self-hosted Loki published on the internet behind an authenticating proxy. If access is restricted by IP address, allow the SquaredUp addresses listed in [Data security](https://docs.squaredup.com/reference/security/data-security).
- **Relay agent**: use this for a Loki on a private network. [Install a relay agent](https://docs.squaredup.com/features/connect-and-explore/relay-agents) on a machine that can reach Loki's HTTP port (usually `3100`, or your gateway's port), then select that agent when you add the data source. The **Instance URL** is then resolved from the agent, so an internal hostname works.

### 2. Get credentials

**Grafana Cloud Logs:**

1. Sign in to the [Grafana Cloud Portal](https://grafana.com/auth/sign-in) and select your stack.
2. On the **Loki** tile, select **Details**. Copy the **URL** for the **Instance URL** field, and the **User** (a number) for the **Username** field.
3. Go to **Security → Access Policies** and select **Create access policy**. Give it the **logs:read** scope only, since the plugin never writes. See [Access policies](https://grafana.com/docs/grafana-cloud/security-and-account-management/authentication-and-permissions/access-policies/).
4. On the new policy, select **Add token**, then copy the token for the **Password** field. It is shown only once.

**Self-hosted Loki:**

Loki has no authentication of its own. Use **No authentication** when Loki is reached directly. If it sits behind a proxy that checks credentials, choose **Username and password** or **Bearer token** to match the proxy. If Loki runs with multi-tenancy (`auth_enabled: true`), enter the tenant to query in **Tenant ID**.

### 3. Add the data source

Enter the **Instance URL** and choose an **Authentication** method. Leave **Service label** as `service_name` unless your logs identify the service with a different label, such as `app` or `job`. Leave **Host label** empty to have the plugin find the host label itself.

## Configuration fields

| Field | What it is | Where to find it | Required |
| ----- | ---------- | ---------------- | -------- |
| **Instance URL** | The base URL of the Loki HTTP API, without `/loki/api/v1`, for example `https://logs-prod-012.grafana.net` or `http://loki.example.com:3100`. Use `https://` whenever the plugin sends credentials, as `http://` sends them unencrypted. | Grafana Cloud Portal → your stack → **Loki → Details → URL**, or the address your log shippers push to, without the `/loki/api/v1/push` path. | Yes |
| **Authentication** | How the plugin signs in: **Username and password**, **Bearer token**, or **No authentication**. | — | Yes |
| **Username** | For Grafana Cloud, the numeric Loki user (instance ID). For a proxy, its username. | Grafana Cloud Portal → **Loki → Details → User**. | When using username and password |
| **Password** | For Grafana Cloud, an access policy token with the **logs:read** scope. For a proxy, its password. | Grafana Cloud Portal → **Security → Access Policies**. | When using username and password |
| **Bearer token** | A token sent as `Authorization: Bearer <token>`, for a proxy that expects one. | Your proxy's configuration. | When using a bearer token |
| **Tenant ID** | The tenant to query in a multi-tenant Loki, sent as the `X-Scope-OrgID` header. Leave it empty for Grafana Cloud and single-tenant Loki. | The `X-Scope-OrgID` value your log shippers send. | No |
| **Service label** | The log stream label that names a service. Each value becomes a **Service** object. Defaults to `service_name`, which Loki 3 adds to streams by default. If your Loki is older or has service name discovery turned off (`discover_service_name: []`), enter a label your streams carry, such as `app` or `job`. | Grafana **Explore → Loki → Label browser**. | Yes |
| **Host label** | The log stream label that names a host. Each value becomes a **Host** object. Leave it empty to use the first of `host`, `hostname`, `host_name`, `nodename`, `node_name` or `node` that your logs carry. | Grafana **Explore → Loki → Label browser**. | No |

When you save, the plugin checks it can connect and authenticate by listing Loki's labels. A failure means the URL is unreachable (from the relay agent, if you selected one), the credentials are wrong, or the access policy token lacks the **logs:read** scope.

## What this plugin monitors

- **Log activity**: how many log lines each service writes over time, split by level, host or any other label, and how much log data each service stores.
- **Errors**: error lines over time and by service, and the most recent error lines in full.
- **Recurring messages**: the log patterns Loki detects, and how often each one occurs.
- **Alerts**: the alerting rules evaluated by the Loki ruler, and whether each one is firing, pending or inactive.
- **Your own queries**: any LogQL metric query, charted as time series.

The out-of-the-box dashboards include an **Overview** of every service, plus a perspective for each **Service** and each **Host**.

## Data streams

- **Log Lines**: the most recent log lines, newest first, with their time, service, level and host. Filter with a LogQL pipeline such as `|= "error"`. For any or all services and hosts.
- **Log Rate**: the number of log lines per interval, split by a label you choose (`detected_level` by default), or one total per label for the whole timeframe. For any or all services and hosts.
- **Log Volume**: the bytes of logs stored over the timeframe, split by service or another stream label such as `stack`, or one total. For any or all services and hosts.
- **Active Services**: the services that wrote logs in the timeframe, one row per service. For any or all hosts.
- **Log Patterns**: the recurring log line patterns Loki has detected, with a count per interval. For any or all services and hosts.
- **LogQL Metric Query**: runs a LogQL metric query you write, such as `sum by (host) (rate({job="docker"} |= "error" [$__auto]))`, and returns time series. `$__auto` and `$__interval` are replaced with a step that suits the timeframe, and `$__range` with the whole timeframe.
- **Alert Rules**: each alerting rule in the Loki ruler, with its state, severity, summary and active alert count. Account-wide.

## What gets indexed

| Object type | API source | Represents |
| ----------- | ---------- | ---------- |
| **Service** | `GET /loki/api/v1/label/<Service label>/values`, last 24 hours | One value of the **Service label**, such as a container or application name. |
| **Host** | `GET /loki/api/v1/labels`, then `GET /loki/api/v1/index/volume` split by host and service, last 24 hours | One value of the host label, such as a server or node name. |

**Relationships:** each Host links to the Services that logged from it in the 24 hours before the import.

Objects are refreshed every 12 hours. A service or host that has written no logs in the 24 hours before an import isn't imported, and no Hosts are imported when the logs carry no host label.

## Known limitations

- **Log Lines returns at most 2,000 lines per tile.** Loki has no paging, and larger results exceed SquaredUp's 6 MB response limit. Very long lines, such as stack traces, can reach the limit sooner, so lower **Maximum lines** if a tile fails with a size error.
- **Log Volume returns at most 1,000 rows when split.** Loki caps volume results at 1,000 series, so turn on **Total for the timeframe** for an overall figure.
- **Active Services can include services that went quiet shortly before the timeframe.** Loki answers it from its label index, which works in chunks of several hours, so a short timeframe can list a service that stopped logging a few hours earlier.
- **Log Volume splits only by stream labels.** Structured metadata such as `detected_level` isn't indexed for volume, so splitting by it returns nothing. Use **Log Rate** to split by level.
- **Log Patterns needs the pattern ingester.** Self-hosted Loki must run with `pattern_ingester.enabled: true`, and patterns cover only the period the ingester has kept. Patterns aren't labelled with their service, so select a service to see its own patterns. With several services selected, identical patterns are combined.
- **Alert Rules shows ruler rules only.** It reads the Loki ruler. Alerts defined in Grafana Alerting aren't included. Rule summaries are shown as written, so placeholders such as `{{ $labels.host }}` aren't filled in.
- **Services are matched by one label.** A service that runs on several hosts is one **Service** object. The Service perspective splits its log lines by host.
- **Host relationships cover up to 1,000 host and service pairs.** Loki returns at most 1,000 series per volume query, so very large estates may import some Hosts without all of their Services.
- **Log Volume doesn't split by Host automatically.** Loki's volume index needs the exact label name, so type your host label, such as `host`, in **Split by**. **Log Rate** offers **Host** as a choice.
