Monitor the devices discovered by [LibreNMS](https://www.librenms.org) from SquaredUp. See which devices are up or down, current alerts, the status and traffic of each device's ports, and the LibreNMS event log, using the [LibreNMS API](https://docs.librenms.org/API/).

## Before you start

- A LibreNMS server reachable from SquaredUp. For a server on a private network, add the data source through a SquaredUp relay agent that can reach it.
- A LibreNMS user who can see every device you want in SquaredUp, for example one with the **global-read** role. The plugin only reads from LibreNMS.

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

## What this plugin monitors

- **Devices**: every device LibreNMS polls, with its status, uptime, OS, hardware, serial number and location.
- **Alerts**: alerts raised by LibreNMS alert rules, alerting or acknowledged.
- **Ports**: the status, speed, traffic and error rates of each port on a device.
- **Events**: the LibreNMS event log, for all devices or one.

The out-of-the-box dashboards are an **Overview** and a **Device** perspective.

## Data streams

| Data stream | Description |
| --- | --- |
| Devices | Every device with its current status, uptime, OS, hardware and location. Optionally filtered to chosen devices. |
| Alerts | Alerts in the chosen **State** (**Alerting** or **Acknowledged**), with the device, rule, severity and when the state last changed. Optionally filtered to chosen devices. |
| Device Ports | Each port on a device with its status, speed, current in and out traffic, utilization and error rates. |
| Event Log | Event log entries in the timeframe, newest first. Optionally filtered to one device. |

## What gets indexed

| Object type | Properties |
| --- | --- |
| Device | Hostname, sysName, IP address, type, OS, OS version, hardware, serial number and location |

Devices are imported every 12 hours.

## Known limitations

- **Very large installations**: the LibreNMS API can't page the device list, so the import and the **Devices** stream read every device in one request. SquaredUp limits a response to about 6 MB.
- **Event Log**: returns at most 1,000 entries per request. Narrow the timeframe or choose a device to see older entries.
- **Traffic is current only**: LibreNMS keeps traffic history in RRD files, which its API only returns as graph images, so port traffic and utilization are the latest polled values rather than history.
- **Read-only**: the plugin never acknowledges alerts or changes anything in LibreNMS.
