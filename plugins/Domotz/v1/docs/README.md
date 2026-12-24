Monitor the networks you manage with [Domotz](https://www.domotz.com) through the [Domotz Public API](https://portal.domotz.com/api/): collectors, the devices they discover, response times, metrics and alerts.

## Setup

You will need a Domotz **API key** and the region of the server it belongs to.

1. Sign in to the [Domotz Portal](https://portal.domotz.com).
2. Go to **Settings > Services > API Keys** ([direct link](https://portal.domotz.com/portal/settings/services?selected_menu=api_keys)) and create an API key.
3. Note the server shown with the key. `api-us-east-1-cell-1.domotz.com` is **US** and `api-eu-west-1-cell-1.domotz.com` is **EU**.
4. Select that **Region**, then paste the key into the **API key** field.

## Configuration fields

| Field | What it is | Where to find it | Required |
| ----- | ---------- | ---------------- | -------- |
| **Region** | The Domotz server that holds the account. | Domotz Portal > **Settings > Services > API Keys**. | Yes |
| **API key** | Authenticates every request. It gives access to the collectors its owner can see. | Domotz Portal > **Settings > Services > API Keys**. | Yes |

When you save, the plugin checks the key by reading the account it belongs to. If the check fails, confirm the key is still active and that the region matches its server.

## What this plugin monitors

- **Collectors** — whether each one is online, its uptime and outages, its internet speed, and its connection events.
- **Devices** — current status, uptime, response time, packet loss, events, and every metric Domotz collects from the device.
- **TCP services** — whether each monitored port on a device is reachable.
- **Alerts** — what triggered, when, how severe it was, and whether it is still open.
- **Account activity** — who did what in Domotz, from the audit log.

Out-of-the-box dashboards: **Overview**, **Organization**, **Collector**, **Device** and **Alert Rule**.

## Data streams

Account-wide:

- **Collectors** — every collector with its current status, organization and location. Can be filtered by organization or collector.
- **Collector Uptime** — uptime percentage, downtime and outage count for each collector. Can be filtered by collector.
- **Alerts** — alerts triggered in the timeframe, with their rule, device and collector. Can be filtered by collector, device, alert rule, severity and status.
- **Audit Log** — actions performed in the Domotz account, who performed them, and the outcome.

Per collector:

- **Devices** — the collector's devices with their current status and details.
- **Collector Events** — when the collector went online or offline, or lost and recovered its connection.
- **Internet Speed** — download and upload speeds from the collector's speed tests.
- **Device Response Times** — latest response time and packet loss of each device, with its weekly baseline.
- **TCP Services** — current status of each monitored TCP port.

Per device:

- **Device Status** — current status and details.
- **Device Uptime** — uptime percentage, downtime and outage count.
- **Device Events** — status, IP address and configuration changes.
- **Device Response Time History** — response time and packet loss over time.
- **Device Metrics** — the current value of every metric.
- **Device Metric History** — recorded values of one metric that you pick.

Used by the plugin itself, and hidden from the data stream list:

- **Account** — checks the API key when you save the configuration.
- **Organizations** and **Alert Rules** — import those objects.
- **Device Metric Picker** — lists the metrics that you can pick in **Device Metric History**.

## What gets indexed

| Object type | API source | Represents |
| ----------- | ---------- | ---------- |
| **Organization** | `GET /organization` | An organization that groups collectors. |
| **Collector** | `GET /agent` | A Domotz collector (called an agent in the API) installed on a network. |
| **Device** | `GET /agent/{agent_id}/device` | A device that a collector monitors. |
| **Alert Rule** | `GET /alert-rule` | An alert rule configured in the account. |

**Relationships:** a device is monitored by a collector, and a collector belongs to an organization.

## Known limitations

- **31-day limit on history.** Domotz rejects longer ranges for uptime, events, internet speed, response time and metric history, so those streams offer timeframes up to **Last 30 days**, **This month** and **Last month**. **Alerts** and **Audit Log** accept longer ranges.
- **Long alert and audit log ranges can be cut short.** Domotz returns at most 100 entries per request. On a busy account, a long timeframe may not finish loading, and the tile then shows a warning that data is incomplete. Choose a shorter timeframe or add a filter.
- **API usage is limited.** Domotz limits the number of API calls per day and the number at the same time. Each import makes at least one call per collector.
- **Device uptime depends on the collector.** Domotz may report a device as up for time when its collector was offline. **Device Uptime** includes the collector's own uptime so you can compare them.
- **Response time history is short.** Domotz checks response times about every 30 minutes, and may keep fewer days of history than the timeframe you choose.
- **Only numeric metrics can be charted.** **Device Metric History** shows text values, including values with a unit such as `15G`, only in **Recorded value**.
- **New objects appear after the next import.** Until then, tiles show the ID of a new device, collector or alert rule instead of its name. Devices hidden or removed in Domotz also show as an ID.
- **SNMP community strings are not shown.** Domotz includes these passwords in its device data. The plugin leaves them out of tiles and imported objects.
- **Not included:** configuration backups, applications, power outlets, IP conflicts and custom driver management.
- **Read-only.** The plugin never changes anything in Domotz.
