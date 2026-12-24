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
- **Alerts** — what triggered, how severe it was, whether it is still open, which alerts are noise, and which rules never trigger.
- **Gaps in monitoring** — offline devices with no alert, devices Domotz cannot log in to, unmanaged devices, and failing custom integration scripts.
- **Account activity** — who did what in Domotz, from the audit log.

Out-of-the-box dashboards:

- **Overview** — collector status, uptime against target, alert noise and the age of open alerts.
- **Alert Quality** — which rules and devices cause the noise, with a suggested action, plus time to resolve and rules that never trigger.
- **Monitoring Gaps** — problems that no alert is telling you about.
- **Site Comparison** — every collector side by side: uptime, devices offline, alerts per device, internet speed and connection quality.
- **Organization**, **Collector**, **Device** and **Alert Rule** — detail for the one you select. **Organization** suits a service review with a customer.

Uptime tiles use a target of **99.9%**, which allows about 43 minutes of downtime in 30 days. To change it on the **Overview**, **Collector** and **Device** dashboards, edit the tile and set **Uptime target (%)**, then update any title or label that mentions 99.9%. On **Site Comparison** and **Organization** the target is part of a query that joins several data streams.

## Data streams

Account-wide:

- **Collectors** — every collector with its current status, organization and location. Can be filtered by organization or collector.
- **Collector Uptime** — uptime percentage, downtime and outage count for each collector, compared with an uptime target. Can be filtered by collector.
- **Alerts** — alerts triggered in the timeframe, with their rule, device and collector. Can be filtered by collector, device, alert rule, severity and status.
- **Open Alerts** — every alert from the last 365 days that is still open, with how many days it has been open. Can be filtered by collector, device, alert rule and severity.
- **Alert Rule Activity** — how often each alert rule triggered in the last 365 days, and how many devices or collectors the silent rules apply to.
- **Audit Log** — actions performed in the Domotz account, who performed them, and the outcome.

Per collector:

- **Devices** — the collector's devices with their current status and details, and how many other devices connect through each one.
- **Monitoring Coverage** — each device with its open alerts, its alert history and any login problem.
- **Unmanaged Devices** — devices the collector found that Domotz is not set to monitor.
- **Collector Events** — when the collector went online or offline, or lost and recovered its connection.
- **Internet Speed** — download and upload speeds from the collector's speed tests.
- **Device Response Times** — latest response time and packet loss of each device, with its weekly baseline.
- **TCP Services** — current status of each monitored TCP port.
- **Collector Metrics** — the current value of every metric of the collector, including connection latency, jitter, packet loss and connectivity checks.
- **Collector Metric History** — recorded values of one collector metric that you pick.
- **Site Device Metrics** — the current value of every metric on every device, to compare devices at a site.
- **Script Failures** — custom integration scripts that failed, with the device and the error.

Per device:

- **Device Status** — current status and details.
- **Device Uptime** — uptime percentage, downtime and outage count, compared with an uptime target.
- **Device Events** — status, IP address and configuration changes.
- **Device Response Time History** — response time and packet loss over time.
- **Device Metrics** — the current value of every metric.
- **Device Metric History** — recorded values of one metric that you pick.
- **Device Alert Rules** — the alert rules applied to the device.

Per alert rule:

- **Alert Rule Details** — the rule's condition, how many devices or collectors it applies to, and how many contact channels it notifies.

Used by the plugin itself, and hidden from the data stream list:

- **Account** — checks the API key when you save the configuration.
- **Organizations** and **Alert Rules** — import those objects.
- **Device Metric Picker** and **Collector Metric Picker** — list the metrics that you can pick in the metric history streams.

## What gets indexed

| Object type | API source | Represents |
| ----------- | ---------- | ---------- |
| **Organization** | `GET /organization` | An organization that groups collectors. |
| **Collector** | `GET /agent` | A Domotz collector (called an agent in the API) installed on a network. |
| **Device** | `GET /agent/{agent_id}/device` and `GET /agent/{agent_id}/network-topology` | A device that a collector monitors. |
| **Alert Rule** | `GET /alert-rule` | An alert rule configured in the account. |

**Relationships:** a device is monitored by a collector, a device is connected to the switch or router in front of it, and a collector belongs to an organization. Device connections come from the Domotz network topology, so they exist only where Domotz has worked it out.

## Known limitations

- **31-day limit on history.** Domotz rejects longer ranges for uptime, events, internet speed, response time and metric history, so those streams offer timeframes up to **Last 30 days**, **This month** and **Last month**. **Alerts** and **Audit Log** accept longer ranges.
- **Long alert and audit log ranges can be cut short.** Domotz returns at most 100 entries per request. On a busy account, a long timeframe may not finish loading, and the tile then shows a warning that data is incomplete. Choose a shorter timeframe or add a filter.
- **API usage is limited.** Domotz limits the number of API calls per day and the number at the same time. Each import makes two calls per collector.
- **Some dashboards query every collector.** **Site Comparison** and **Monitoring Gaps** make several calls per collector each time they load. On an account with 100 or more collectors they can be slow or incomplete. Use the **Collector** dashboard instead, or edit the tiles to choose fewer collectors.
- **Alert history is capped in two streams.** **Monitoring Coverage** counts at most the latest 1,000 open and 1,000 resolved alerts per collector, and shows a warning when there are more. **Script Failures** returns the latest 1,000 failures per collector.
- **Device status is out of date while a collector is offline.** Domotz keeps the last status it saw. **Site Comparison** and the **Collector** dashboard show it as unknown.
- **Connection quality needs speed tests.** Speed and latency tiles are empty for collectors that do not run them.
- **Tiles that combine alerts with organizations are empty when there are no alerts** in the selected timeframe.
- **Device uptime depends on the collector.** Domotz may report a device as up for time when its collector was offline. **Device Uptime** includes the collector's own uptime so you can compare them.
- **Response time history is short.** Domotz checks response times about every 30 minutes, and may keep fewer days of history than the timeframe you choose.
- **Only numeric metrics can be charted.** **Device Metric History** shows text values, including values with a unit such as `15G`, only in **Recorded value**.
- **New objects appear after the next import.** Until then, tiles show the ID of a new device, collector or alert rule instead of its name. Devices hidden or removed in Domotz also show as an ID.
- **Some sensitive details are left out.** Domotz includes SNMP community strings (passwords) in device data, email addresses in alert rules, and command output in script logs. The plugin does not show or import them.
- **Not included:** configuration backups, applications, power outlets, IP conflicts, VPN sessions, and managing custom integration scripts.
- **Read-only.** The plugin never changes anything in Domotz.
