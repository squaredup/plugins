Monitor your [UniFi](https://ui.com) consoles, sites, network devices and Protect devices in SquaredUp, and see how they connect: which switch port each access point, switch and wired client hangs off. Data comes from the [Site Manager API](https://developer.ui.com/site-manager/v1.0.0/gettingstarted), and from each console's [Network](https://developer.ui.com/network/v11.0.104/gettingstarted) and [Protect](https://developer.ui.com/protect/v7.4.112/gettingstarted) applications through the Site Manager Cloud Connector, so no agent or open port is needed on site.

## Before you start

You need a Site Manager API key.

1. Sign in to [unifi.ui.com](https://unifi.ui.com).
2. Go to **Settings → API Keys** and select **Create New API Key**.
3. Copy the key and paste it into the **API Key** field.

A key created by a console owner can only reach that owner's consoles. To monitor every console in an organization, create the key as an organization admin. Keys created inside a console's Network application (**Settings → Control Plane → Integrations**) don't work with Site Manager.

Console details (sites, networks, clients, ports, radios, cameras and sensors) need **UniFi OS 5.0.3** or later on the console.

## Configuration fields

| Field | What it is | Where to find it | Required |
| --- | --- | --- | --- |
| **API Key** | Authenticates every request, including those relayed to your consoles. | [unifi.ui.com](https://unifi.ui.com) → **Settings → API Keys**. | Yes |

On save, SquaredUp lists the consoles on the account. If that fails, check that the key is a Site Manager key and hasn't been revoked.

## What this plugin monitors

- **Consoles and sites**: connection state, application versions, device and client counts, and devices waiting to be adopted.
- **Network devices**: status, CPU, memory, load and uptime; switch port link state, speed and PoE; access point radio channels and retry rates.
- **Network configuration**: networks (VLANs), WiFi broadcasts (SSIDs), WANs, firewall zones and policies, and VPN servers and tunnels.
- **Clients**: wired and wireless clients currently connected, and the device each is connected to.
- **Internet connections**: ISP latency, packet loss, throughput, uptime and issues for each WAN, with up to 30 days of history.
- **Wi-Fi quality**: each wireless client's experience score, and the site's Wi-Fi retry rate.
- **Upkeep and security**: devices with firmware updates waiting, and whether the gateway's threat protection is on.
- **Protect**: camera settings and smart detection, and sensor temperature, humidity, light, battery, door and motion readings.

The out-of-the-box dashboards include **Site Status**, and a perspective for every object type: **Network**, **Protect** and **Access** devices, **Consoles**, **Sites**, **Networks**, **WiFi Broadcasts**, **WANs**, **Firewall Zones** and **Clients**.

## Data streams

- **Hosts**: consoles on the account with connection state and application versions. Account-wide.
- **Sites**: network sites with device, client and notification counts, Wi-Fi retry rate, WAN uptime and the gateway's threat protection (IPS) mode. Account-wide.
- **Devices**: every device on the account with status, model and firmware. Account-wide.
- **Device Info**: status, model and firmware of the selected devices.
- **Device Statistics**: latest CPU, memory, load, uptime and uplink throughput. Per network device.
- **Switch Ports**: link state, speed and PoE for each port. Per network device.
- **Access Point Radios**: band, channel, width, standard and retry rate for each radio. Per network device.
- **Pending Devices**: devices waiting to be adopted. Per console.
- **Clients**: connected clients with connection type, address and the device each is connected to. Per site, filterable by connection type.
- **Device Clients**: the clients connected to a device, with Wi-Fi band, channel and experience score for wireless clients. Per network device.
- **WiFi Experience**: each wireless client's experience score, access point, SSID, band and channel. Per site.
- **Client Details**: whether a client is connected now, with its address, connection time and the device it's connected to. Per client.
- **Networks**, **WiFi Broadcasts**, **WANs**, **Firewall Zones**: network configuration. Per site.
- **Network Details**: subnet, DHCP, DNS and isolation settings. Per network.
- **WiFi Broadcast Details**: security type, frequencies and roaming, isolation and band steering settings. Per WiFi broadcast; passphrases are never returned.
- **WAN Status**: ISP, external IP, port state, uptime, failover priority and issues. Per WAN.
- **Firewall Policies**: policies with their action and source and destination zones. Per site.
- **Firewall Zone Policies**: policies into, out of or within a zone. Per firewall zone.
- **VPN Servers**, **Site-to-Site VPN Tunnels**: VPN configuration. Per site.
- **WAN Connections**: ISP connection health for each WAN, with its latest speed test result and when it last passed. Account-wide.
- **WAN Issues**: recent ISP connection issues. Account-wide.
- **WAN Metrics**: latency, packet loss, downtime, uptime and speed for every WAN, in 5-minute intervals up to 24 hours and hourly up to 30 days. Account-wide. Speed is the WAN's latest passed speed test at each point in time.
- **WAN Configured Speed**: the download and upload speed configured for each WAN, used for SLA tracking. Account-wide.
- **WAN History**: the WAN metrics for one WAN, with both measured and configured speed. Per WAN.
- **WAN Speed Tests**: each speed test the console ran on a WAN, with download, upload, latency and whether it passed. Per WAN.
- **Cameras**: camera state, video and audio settings and smart detection types. Per Protect device.
- **Sensors**: battery, temperature, humidity, light, door and motion readings. Per Protect device.

## What gets indexed

| Object type | API source | Represents |
| --- | --- | --- |
| **UniFi Network** | Site Manager `/v1/devices`, plus Network devices and topology | A gateway, switch or access point. |
| **UniFi Protect** | Site Manager `/v1/devices` | A camera, chime, sensor or other Protect device. |
| **UniFi Access** | Site Manager `/v1/devices` | An Access door reader or hub. |
| **Console** | Site Manager `/v1/hosts` | A UniFi console or self-hosted server. |
| **Site** | Network `/v1/sites` | A site managed by a console's Network application. |
| **Network** | Network `/v1/sites/{siteId}/networks` | A network (VLAN). |
| **WiFi Broadcast** | Network `/v1/sites/{siteId}/wifi/broadcasts` | A WiFi network (SSID). |
| **WAN** | Network `/v1/sites/{siteId}/wans` | A WAN interface. |
| **Firewall Zone** | Network `/v1/sites/{siteId}/firewall/zones` | A firewall zone. |
| **Client** | Network `/v1/sites/{siteId}/clients` | A wired client connected at import time. |

**Relationships:**

- Devices belong to their console and site.
- Each network device links to the device it uplinks to.
- Wired clients link to the device they're plugged into.
- Protect devices link to the wired client they appear as, so a camera traces through to its switch.
- Networks, WiFi broadcasts, WANs and firewall zones belong to their site.
- WiFi broadcasts link to their network, and firewall zones to the networks and WANs they contain.

## Known limitations

- **Rate limit**: the Cloud Connector allows 100 requests per minute per console, shared by imports and dashboard tiles. Per-device tiles (statistics, ports, radios) make one or two requests per selected device.
- **Uplink topology** comes from an undocumented Network application endpoint. If a firmware update changes or removes it, devices still import, but without uplink relationships.
- **Clients**: only wired clients are imported, because the API lists only currently connected clients, and wireless clients come and go between imports. Wireless clients are available in the **Clients** stream.
- **WAN Status**, **WAN History** and **WAN Speed Tests** match a WAN to its Site Manager data by ISP name, because the two APIs share no ID. A WAN renamed away from its ISP name, or two WANs with the same ISP, can't be matched unless the site has only one WAN: WAN Status then shows the WAN as unknown, and WAN History and WAN Speed Tests return no data.
- **Current values only**: apart from the WAN metrics and speed tests, the streams return the latest values, with no history.
- **Wi-Fi experience scores** come from the same undocumented topology endpoint as uplinks, and **speed test results** from another undocumented Network application endpoint. A failed speed test reports no speed; the speed columns keep the latest passed result.
