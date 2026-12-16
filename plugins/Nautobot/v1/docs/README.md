Visualize your [Nautobot](https://networktocode.com/nautobot/) network source of truth in SquaredUp: locations, racks, devices, virtual machines, IP prefix capacity, circuits, data quality gaps, job results and the change log. Data comes from the [Nautobot REST API](https://docs.nautobot.com/projects/core/en/stable/user-guide/platform-functionality/rest-api/overview/) and the [Nautobot GraphQL API](https://docs.nautobot.com/projects/core/en/stable/user-guide/platform-functionality/graphql/).

## Setup

You need the address of your Nautobot instance and an **API token** for a user that can view the objects you want in SquaredUp. The plugin supports Nautobot 2.0 and later.

1. Sign in to Nautobot in a browser and note the address, for example `https://nautobot.example.com`.
2. Open the user menu (top right) and choose **Profile**, then **API Tokens** and **Add a token**.
    - Leave **Write enabled** unticked. The plugin only reads data.
    - If you set **Allowed IPs**, include the addresses SquaredUp connects from, or the on-premises agent's address.
3. Copy the key.
4. In SquaredUp, enter the address in **Nautobot URL** and paste the key into **API token**.

The token inherits the permissions of the user that owns it. Objects the user cannot view are not imported.

## Configuration fields

| Field | What it is | Where to find it | Required |
| ----- | ---------- | ---------------- | -------- |
| **Nautobot URL** | The address of the Nautobot instance. Do not include `/api`. If you do, it is removed automatically. | The address bar when Nautobot is open in a browser. | Yes |
| **API token** | The 40-character API token. It is sent as `Authorization: Token <key>`. Including a leading `Token` is fine. | Nautobot → user menu → **Profile** → **API Tokens**. | Yes |
| **Ignore certificate errors** | Skips TLS certificate validation. Only turn this on for self-managed instances that use a self-signed or private CA certificate. | n/a | No |

When you save, the plugin checks two things:
1. It calls the Nautobot status endpoint. A failure here means the address is unreachable, or the token is invalid, expired or not allowed from SquaredUp's address.
2. It reads the list of locations. A warning here means the token's user can't view DCIM objects.

## What this plugin monitors

Nautobot records the intended state of your network, not live health, so the dashboards show inventory, capacity, lifecycle and activity rather than up/down status. The plugin works with any Nautobot 2.x or 3.x instance, self-managed or hosted.

- **Inventory**: locations, racks, devices, virtual machines, circuits, IP addresses and VLANs. This covers status, role, manufacturer, model, platform, tenant and location.
- **Locations**: Nautobot's location tree (for example Region → Site → Building), whatever location types you use. Filtering on a location includes everything beneath it.
- **IP capacity**: prefix utilization, calculated the same way as Nautobot. Containers count their child prefixes, and networks and pools count their IP addresses.
- **Rack capacity**: rack units used and free per rack, and power feeds with their available power.
- **Lifecycle**: device software versions and their end-of-support dates, and objects that aren't active.
- **Data quality**:
  - Devices missing a serial number, primary IP, tenant, platform or rack.
  - Devices not updated in a long time.
  - Unassigned IP addresses, and virtual machines without a primary IP.
- **Activity**: the Nautobot change log, by user, action and object type, and job results, including failed jobs.
- **Custom fields**: every custom field on locations, racks, devices, virtual machines, prefixes, circuits, IP addresses, VLANs and power feeds appears as an extra column.
- **Tags**: Nautobot tags appear as a **Tags** column, can filter list streams, and are stored on imported objects so Collections and scopes can match them.

**Dashboards.** The out-of-the-box dashboards are **Overview** (including a map of locations that have coordinates), **Inventory and Lifecycle**, **Data Quality**, **Change and Job Activity**, **IPAM Capacity** and **Rack Capacity**. There is also a perspective dashboard for each **Location**, **Rack**, **Device**, **Virtual Machine**, **Prefix** and **Circuit**.

## Data streams

- **Object Breakdown**: counts of locations, racks, devices, virtual machines, prefixes, IP addresses, VLANs or circuits, grouped by the fields you choose, such as status, role, location, manufacturer, model, platform, software version or data gaps. Several object types can be counted in one request. The counts are complete on large instances, because Nautobot returns only the grouped fields and the stream returns counts rather than objects. The out-of-the-box summary tiles use it.
- **Change Breakdown**: counts of Nautobot changes in the timeframe, grouped by action, user, object type, hour or day. Complete on busy instances, for timeframes up to 30 days.
- **Job Breakdown**: counts of job runs in the timeframe, grouped by status, job, hour or day, with an optional **Status** filter. Complete on busy instances.
- **Locations**: every location with its full path, location type, parent, status, tenant, facility, address and coordinates. Account-wide, with optional **Location(s)** (includes the locations beneath), **Location type(s)** and **Tag(s)** filters, and an **Only locations with coordinates** option for maps.
- **Racks**: every rack with location, rack group, status, role, height, device count, used and free units, and utilization. Account-wide, with optional **Rack(s)**, **Location(s)** and **Tag(s)** filters.
- **Devices**: every device with status, role, manufacturer, model, platform, location, rack and position, serial, tenant, primary IP, software version and end of support, and data-quality flags. Account-wide, with optional **Device(s)**, **Location(s)**, **Rack(s)**, **Role(s)** and **Tag(s)** filters, a **Not updated for (days)** filter, and a **Filter** that takes Nautobot GraphQL filter arguments such as `has_primary_ip: false`.
- **Virtual Machines**: every virtual machine with status, role, cluster, location, platform, vCPUs, memory, disk and primary IP. Account-wide, with optional **Virtual machine(s)**, **Location(s)**, **Role(s)** and **Tag(s)** filters.
- **Prefixes**: every IP prefix with type, namespace, status, role, VLAN, locations and parent. Account-wide, with optional **Prefix(es)**, **Location(s)** and **Tag(s)** filters.
- **Prefix Utilization**: size, used and available space, and utilization for each prefix. Account-wide, with optional **Prefix(es)**, **Location(s)** and **Tag(s)** filters.
- **Circuits**: every circuit with provider, type, status, commit rate, install date, and the location or provider network at each end. Account-wide, with optional **Circuit(s)**, **Location(s)** and **Tag(s)** filters.
- **IP Addresses**: every IP address with status, role, DNS name, parent prefix and namespace, and the device or virtual machine interface it is assigned to. Account-wide, with optional **Device(s)**, **Virtual machine(s)**, **Prefix(es)** and **Tag(s)** filters.
- **VLANs**: every VLAN with VLAN ID, status, role, group, tenant, locations and prefixes. Account-wide, with optional **Location(s)** and **Tag(s)** filters.
- **Power Feeds**: every power feed with location, power panel, rack, status, type, supply, phase, voltage, amperage, maximum utilization, available power and whether it is cabled. Account-wide, with optional **Location(s)**, **Rack(s)** and **Tag(s)** filters.
- **Device Interfaces**: interfaces on the selected devices, with status, type, mode, VLANs, IP addresses, cabling and what each is connected to. Per device.
- **Object Changes**: the Nautobot change log, with time, user, action, object type and object. Account-wide, for timeframes up to 30 days, with optional **Object**, **Action** and **Object type** filters, and a **Latest 1,000 changes only** option that reads just the most recent page.
- **Job Results**: Nautobot job runs with status, start and finish times, duration, worker, and error and warning counts. Account-wide, with an optional **Status** filter.
- **Instance Status**: the Nautobot version, installed apps and the number of background workers.
- **GraphQL Query**: runs a Nautobot GraphQL query you write and returns one row per item in the first list in the result, with nested fields flattened into columns.
  - Use it for views the other streams don't cover, including data from installed Nautobot apps.
  - Build and test queries in Nautobot's GraphiQL explorer at `https://<your-nautobot>/graphql/`.
- **Tags**, **Roles** and **Location Types**: hidden helper streams that fill the filter drop-downs.

**Selected objects and Collections.** The object filters (**Location(s)**, **Rack(s)**, **Device(s)** and so on) return only the selected objects, read live from Nautobot, including their custom fields and tags. To show a whole Collection, add a dashboard variable based on the Collection, allow multiple selection, default it to all objects, and bind the filter to that variable.

## What gets indexed

| Object type | API source | Represents |
| ----------- | ---------- | ---------- |
| **Location** | `GET /api/dcim/locations/` | Any location in the Nautobot location tree, such as a region, site, building or floor. Named by its full path, for example `EMEA → Netherlands → AMS01`. |
| **Rack** | GraphQL `racks` | An equipment rack. |
| **Device** | GraphQL `devices` | A physical device, such as a switch, router, firewall or server. |
| **Virtual Machine** | GraphQL `virtual_machines` | A virtual machine. |
| **Prefix** | GraphQL `prefixes` | An IPv4 or IPv6 prefix. Prefixes outside the Global namespace are named with their namespace, for example `10.32.0.0/19 (branch)`. |
| **Circuit** | GraphQL `circuits` | A carrier circuit. |

Each object is identified by its Nautobot ID and keeps key properties such as status, location, role and tenant (as **tenantName**), plus a link back to the object in Nautobot.

Each object also keeps its Nautobot tags in the **nautobotTags** property, with one value per tag. To build a Collection from a tag, filter the objects on **NautobotTags** and pick the tag.

Imports run every 12 hours by default. Dashboard tiles query Nautobot live, but SquaredUp caches results briefly, so use the dashboard's refresh button to see a change straight away.

## Known limitations

- **Nautobot 2.0 or later.** Nautobot 1.x uses sites and regions instead of locations and isn't supported.
- **Large instances.** A tile that lists objects reads them page by page for about 12 seconds, then shows what it has with the warning "The request timed out. The tile may not display all available data." Through a relay agent that is roughly 2,500 to 3,500 devices, or a few thousand changes. The counts and charts on the out-of-the-box dashboards use **Object Breakdown** and **Change Breakdown**, so they stay complete. Lists such as **Devices with Data Gaps** and **Job Results** can stop early; filter them by location, role, tag or object to see everything you need. Tested with 18,000 devices and 14,000 changes a day.
- **Response size.** A tile can return up to about 6 MB of data. On very large instances, use the location, tag or other filters on tiles that list devices, IP addresses or interfaces.
- **Change log.** Each change in Nautobot carries a full copy of the object, so the **Object Changes** list can show roughly 15,000 changes at most. **Change Breakdown** counts aren't affected.
- **Prefix utilization** reads the ID of every IP address in each prefix. On instances with very large prefixes, filter the tile by location or prefix.
- **Rack space.** A unit counts as used if a device occupies it on either face. Devices without a rack position, such as devices in device bays, don't use rack units.
- **Power.** Available power is the feed's rated capacity, as calculated by Nautobot. Nautobot doesn't record live power draw.
- **Custom fields.** They appear as columns but aren't indexed, so they can't be used to build Collections or scopes. Use tags to group objects.
- **Tags on imported objects.** Tag changes appear on objects after the next import. The **Tags** column is always live.
- **Nautobot apps** such as Golden Config and Device Lifecycle Management have no dedicated streams. Use the **GraphQL Query** stream to show their data.
