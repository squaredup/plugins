Monitor the network that [LibreNMS](https://www.librenms.org) discovers from SquaredUp. See which devices are up or down, current alerts and alert history, port status and traffic, BGP and OSPF neighbours, traffic bills and the event log, using the [LibreNMS API](https://docs.librenms.org/API/).

## Before you start

- A LibreNMS server reachable from SquaredUp. For a server on a private network, add the data source through a SquaredUp relay agent that can reach it.
- A LibreNMS user who can see every device you want in SquaredUp, for example one with the **global-read** role. The plugin only reads from LibreNMS, so a read-only user is enough.

## Create an API token

1. Sign in to LibreNMS as the user the plugin should read as.
2. Click the gear icon, then **API > API Settings**.
3. Click **Create API access token**, enter a description such as `SquaredUp`, choose an expiry, and click **Create API token**.
4. Copy the token. LibreNMS only shows it once.

Only users allowed to manage API tokens see the **API Settings** page. If it isn't available, ask a LibreNMS administrator to create the token for the read-only user.

## Configuration

| Field | Description |
| --- | --- |
| Server URL | The address used to open LibreNMS in a browser, for example `https://librenms.example.com`. Anything from `/api` onwards is ignored. |
| API token | The API token created above. |
| Server time zone | The time zone LibreNMS records event and alert log times in. Pick it from the list (type part of the name to search, for example `Indianapolis` for `America/Indiana/Indianapolis`), or type any other [IANA name](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones). This is the PHP time zone set in LibreNMS (**Global Settings > System > Time zone**, or `php.ini`). Leave it empty if LibreNMS runs in UTC. |

On save, the plugin reads the LibreNMS version to check the URL and token. If the LibreNMS server's certificate is issued by an internal certificate authority, turn on **Ignore certificate errors** (see [Troubleshooting](#troubleshooting)).

## Troubleshooting

- **`unable to verify the first certificate`**: the relay agent doesn't trust the server's certificate. Relay agents don't use the Windows certificate store. Turn on **Ignore certificate errors**, or make the relay trust your certificate authority (for example with the `NODE_EXTRA_CA_CERTS` environment variable).
- **`LibreNMS rejected the API token (HTTP 401)`**: the token is wrong or has expired. To check it outside SquaredUp, run this on the relay agent machine (Windows):

  ```powershell
  $t = [Net.NetworkCredential]::new('', (Read-Host 'API token' -AsSecureString)).Password
  curl.exe -sS -k --ssl-no-revoke -w "`nHTTP %{http_code}`n" -H "X-Auth-Token: $t" 'https://librenms.example.com/api/v0/system'
  ```

  `HTTP 200` with the LibreNMS version means the token works.
- **`Not found (HTTP 404)`**: the Server URL doesn't point at LibreNMS.
- **Event Log or Alert Log is empty, or times are hours out**: set **Server time zone** to the time zone LibreNMS runs in.

## What this plugin monitors

- **Devices**: every device LibreNMS polls, with its status, uptime, OS, hardware, serial number and location, counts by status, OS, type, location and hardware, and each device's availability, outages, ports, neighbours, VLANs and hardware inventory.
- **Alerts**: current alerts (alerting or acknowledged), the alert history, and the alert rules that raise them.
- **Routing**: BGP sessions and OSPF neighbours, and which aren't established or full.
- **Port groups**: the status and traffic of each port in a LibreNMS port group, such as a group of critical links.
- **Billing**: traffic bills with their commit, 95th percentile and usage, traffic over time and monthly history.
- **Services** and the **event log**.

The out-of-the-box dashboards are **Overview**, **Alerts**, **Routing**, **Billing** and **Inventory**, with perspectives for each **Device**, **Device Group**, **Port Group**, **Bill** and **Alert Rule**.

## Data streams

| Data stream | Description |
| --- | --- |
| Devices | Devices with their status, uptime, OS, hardware and location. Optionally only one **Status**, chosen devices or one device group. |
| Device Counts | Number of devices up, down and disabled, grouped by status, OS, type, location, hardware or OS version. Optionally for one device group. |
| Device Availability | A device's availability over the last 24 hours, 7, 30 and 365 days. |
| Device Outages | A device's outages, with when it went down, came back up and for how long. |
| Device Ports | Each port on a device with its status, speed, current traffic, utilization and error rates. Administratively shut ports show as **Shutdown**. |
| Device Neighbours | A device's CDP and LLDP neighbours, linked to the neighbour's device when LibreNMS monitors it. |
| Device VLANs | The VLANs configured on a device. |
| Device Inventory | A device's hardware components (chassis, modules, power supplies, fans and so on) with model and serial numbers. Ports are left out unless **Components** is **All**. |
| Alerts | Alerts in the chosen **State** (**Alerting** or **Acknowledged**) with the rule, device, severity, what the alert is about, when it was first and last seen, and the acknowledgement note. Optionally for chosen devices or one rule. |
| Alert Log | Alert history in the timeframe: alerted, acknowledged, worse, better and recovered events. Optionally for one device or rule. |
| Alert Rules | Every alert rule with its severity and whether it is enabled. |
| Event Log | Event log entries in the timeframe, newest first. Optionally for one device. |
| BGP Sessions | BGP sessions with their state, peer, remote AS, how long they have been established and the last error. Optionally only sessions that aren't established, or one device. |
| OSPF Neighbours | OSPF neighbours with their state, router ID and retransmit queue. Optionally only neighbours that aren't full, or one device. |
| Port Group Ports | The ports in a port group with their device, status, speed, traffic, utilization and error rates. |
| Bills | Every traffic bill with its commit or quota, 95th percentile and average rates, data transferred and percentage used this period. |
| Bill Traffic | A bill's in, out and total traffic over the timeframe at up to 5-minute resolution, with its 95th percentile and average. |
| Bill History | A bill's past billing periods with their 95th percentile, average, traffic and percentage used. |
| Services | LibreNMS service checks with their status, message and when they last changed. Optionally for chosen devices. |

## What gets indexed

| Object type | Properties |
| --- | --- |
| Device | Hostname, IP address, type, OS, OS version, hardware, serial number and location |
| Device Group | Description and whether membership is dynamic or static |
| Port Group | Description |
| Bill | Bill type, billing day, customer ID and reference |
| Alert Rule | Severity |

Objects are imported every 12 hours.

## Known limitations

- **Traffic history**: LibreNMS keeps device and port history in RRD files, which its API only returns as graph images, so port traffic and utilization are the latest polled values. Bills are the exception: **Bill Traffic** is a real time series.
- **Health sensors**: CPU, memory, temperature and other sensor readings aren't included, because the API returns them one sensor per request.
- **Logs are capped at 1,000 entries per request**: a busy server can log more events than that in an hour. **Event Log** and **Alert Log** return the newest 1,000 in the timeframe, so narrow the timeframe or choose a device to see more.
- **Very large installations**: the API can't page the device list, so the import, **Devices** with nothing chosen and **Device Counts** read every device in one request. SquaredUp limits a response to about 6 MB; 2,500 devices is about 4 MB. A list of every port in the estate is far larger, which is why ports are shown per device or per port group.
- **Removed devices**: BGP sessions, OSPF neighbours and services that belong to devices LibreNMS no longer lists show no device name.
- **Read-only**: the plugin never acknowledges alerts, triggers discovery or changes anything in LibreNMS.
