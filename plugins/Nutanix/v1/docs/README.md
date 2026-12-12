Monitor the health, capacity and performance of your [Nutanix](https://www.nutanix.com) clusters, hosts, VMs and storage containers in SquaredUp, through the [Prism Central APIs](https://developers.nutanix.com/).

> ⚠️ Requires **Prism Central pc.2024.3** or later, which is when the v4 APIs became generally available. The 7.x releases that followed, such as 7.5, also work. Connect the plugin to Prism Central, not to a cluster's Prism Element.

## Setup

Prism Central usually runs on a private network, which SquaredUp's cloud can't reach. Add the data source through a **relay agent** that can reach Prism Central on port 9440.

You will need either an **API key** for a Prism Central service account, or a Prism Central **username and password**.

> ⚠️ Signing in with an API key hasn't yet been tested against a live Prism Central; signing in with a username and password has. If API key sign-in fails, or the **Storage Container Usage** data stream returns errors with an API key, use a username and password instead.

1. Sign in to Prism Central as an administrator.
2. Go to **Admin Center → IAM → Service Accounts** and create a service account for SquaredUp.
3. Assign it a read-only role, such as **Prism Viewer**, that covers the clusters you want to monitor.
4. Create an **API key** for the service account and copy it. The key is shown only once.
5. In SquaredUp, enter the **Prism Central URL**, choose **API key (service account)**, and paste the key into **API key**.

Prism Central uses a self-signed certificate by default. If yours does, turn on **Ignore certificate errors**, or install a certificate the relay agent trusts.

## Configuration fields

| Field | What it is | Where to find it | Required |
| --- | --- | --- | --- |
| **Prism Central URL** | The address of Prism Central, including the port, e.g. `https://prism-central.example.com:9440`. | The address you use to open Prism Central in a browser. | Yes |
| **Authentication** | How the plugin signs in: **API key (service account)** or **Username and password**. | — | Yes |
| **API key** | A service account's API key, sent in the `X-ntnx-api-key` header. | Prism Central → **Admin Center → IAM → Service Accounts**. | With API key |
| **Username** | A Prism Central user with read-only access. Directory users sign in as `user@domain`, not `DOMAIN\user`. | Prism Central → **Admin Center → IAM**. | With username and password |
| **Password** | The password for **Username**. | — | With username and password |

On save, the plugin reads one cluster from Prism Central to check the URL and credentials. If that fails, check that the relay agent can reach Prism Central, that the credentials are valid, and whether **Ignore certificate errors** is needed.

## What this plugin monitors

- **Cluster health and resilience**: availability, operation mode, fault tolerance against the desired level, NCC health score, AOS version and upgrade status.
- **Performance**: CPU, memory, controller IOPS, latency and bandwidth for clusters, hosts, VMs and storage containers, including VM CPU ready time.
- **Capacity**: storage used, free and total per cluster and storage container, data reduction savings, and the vCPUs and memory allocated to VMs against host capacity.
- **Capacity runway**: how fast storage and memory are growing, when each cluster's storage and memory will reach 80% and its storage fill up, and when each storage container will fill up, worked out from the past 30 days of history.
- **Hygiene and risk**: VM protection coverage with a list of every AHV VM and what protects it, guest tools, powered-off VMs still holding disk space, inefficient VMs, and AOS, NCC and AHV version drift across clusters.
- **Data protection**: how recently each AHV VM got a recovery point, whether from backup software that snapshots through Nutanix (such as Veeam, HYCU or Rubrik), a protection policy or another source such as a manual snapshot, the VMs without a recent one, and each protection policy's RPO, retention and categories.
- **Apps and owners**: every user-defined Prism Central category (such as App: Payroll or Owner: Finance) with its VMs' size and protection, how many VMs each category key covers, and the VMs that have no category at all.
- **Alerts**: open Prism Central alerts by severity, with the affected entity, impact and the possible cause Nutanix suggests.
- **Changes**: Prism Central's audit trail of who changed what and when, such as VMs powered on or off, resized, or given new disks, NICs or categories.
- **Inventory**: hosts, VMs, storage containers and categories with their hardware, placement, guest OS, IP addresses, protection and configuration.

The out-of-the-box dashboards include an estate-wide **Overview**, **Capacity**, **Capacity Runway**, **Storage Container Runway**, **Hygiene and Risk**, **Data Protection** and **Apps and Owners** dashboards, plus a perspective for each **Cluster**, **Host**, **VM**, **Storage Container** and **Category**. A VM has two: **VM** for its current state, properties, recovery points, alerts, events and anomalies, and **VM Performance** for its trends. The Category perspective gives an application or team owner one page for the VMs that carry their category, including which of them lack a recent recovery point. Cluster, host, VM, storage container and category names in tables and bar charts link to that object's perspective.

## Data streams

- **Prism Central**: the Prism Central the data source connects to, with its version, size and address.
- **Clusters**: every cluster with its status, full AOS version, node and VM counts and resilience. Can be filtered to clusters.
- **Hosts**: every host with its hypervisor and version, hardware, CVM address and status. Can be filtered to clusters or hosts.
- **VMs**: every VM, on AHV and ESXi clusters, with its hypervisor, power state, sizing, placement, guest OS, IP addresses and categories. Can be filtered to clusters, hosts or categories, and limited to AHV VMs to skip the ESXi request. It can also read only even or odd pages, so a SQL tile can read both halves at once and join them (an empty half returns one row with no ID, to filter out); the out-of-the-box dashboards do this to load large estates faster.
- **Categories**: every user-defined category (or every category, including system ones) with the number of VMs it is assigned to.
- **Recovery Points**: VM recovery points created in the timeframe, newest first, with their age, expiry, consistency and what made them, worked out from their names: backup software, a protection policy, or another source such as a manual snapshot or a script. Can be filtered to VMs, and can read only even or odd pages like the VMs stream.
- **Protection Policies**: every protection policy schedule with its RPO, consistency, local and remote retention, replication and the categories it protects.
- **Storage Containers**: every storage container with its capacity, replication factor and data reduction settings. Can be filtered to clusters.
- **Storage Container Usage**: used, free and total capacity, data reduction and reclaimable snapshot space for every storage container (up to 500), now or a set number of days ago, in one request. It uses Prism Central's v3 groups API, because the v4 API only has statistics per container, and it includes Nutanix-managed containers.
- **Alerts**: open alerts, or all alerts raised in the timeframe; critical and warning by default, with info alerts as an option. Each alert shows when it was raised and when Prism Central last updated it. Can be filtered to clusters, hosts, VMs or storage containers.
- **Alert Count**: how many alerts of one severity are open or were raised in the timeframe, counted by Prism Central in a single request.
- **VM Count**: how many VMs there are, optionally only those powered on or off and only on some clusters, counted by Prism Central with one request for AHV VMs and one for ESXi VMs. Use it for VM counts on busy dashboards: the VMs stream reads a page for every 100 VMs.
- **Events**: events raised on a cluster, host, VM or storage container in the timeframe, such as recovery points. Prism Central filters these itself, so any timeframe works.
- **VM Anomalies**: metrics on a VM that left their learned band. Prism Central records these against the cluster and can't filter them by VM, so the stream reads every anomaly in the timeframe and keeps the VM's own; timeframes are limited to 24 hours.
- **Audits**: Prism Central's audit trail for the timeframe, newest first, with the action, user, entity, cluster and status. Can be filtered to VMs, hosts or clusters. Sign-ins can be included, and so can API token and session records, which make up most of the trail (on one Prism Central, about 690 a day against 75 changes) and slow the stream down, so they are left out by default.
- **Top VMs**: the busiest VMs over the timeframe, ranked by CPU, memory, CPU ready, IOPS or latency. Can be filtered to clusters.
- **Cluster Performance**, **Host Performance**, **VM Performance**, **Storage Container Performance**: utilisation, IOPS, latency, bandwidth and capacity over time for each selected object. Each can be summarised to one row per object (average, peak or latest).

## What gets indexed

| Object type | API source | Represents |
| --- | --- | --- |
| **Cluster** | `GET /api/clustermgmt/v4.0/config/clusters` | A Nutanix cluster registered to Prism Central. Prism Central's own entry is left out. |
| **Host** | `GET /api/clustermgmt/v4.0/config/hosts` | A node in a cluster. |
| **VM** | `GET /api/vmm/v4.0/ahv/config/vms`, then `GET /api/vmm/v4.0/esxi/config/vms` | A virtual machine on an AHV or ESXi cluster. |
| **Storage Container** | `GET /api/clustermgmt/v4.0/config/storage-containers` | A storage container. Nutanix-managed system containers are left out. |
| **Category** | `GET /api/prism/v4.0/config/categories` | A user-defined category, named **Key: Value**. System categories are left out. |

**Relationships:** each host and storage container links to its cluster, and each VM links to its cluster, to the host it runs on and to every category it carries.

## Known limitations

- **Prism Central pc.2024.3 or later (including 7.x)**: the plugin uses the v4 APIs (and the v3 groups API for Storage Container Usage), so older Prism Central versions aren't supported.
- **ESXi clusters**: Prism Central reports less about ESXi VMs than AHV VMs. They have no machine type, protection or creation time, and their performance has no guest memory or disk usage. Protection tiles count AHV VMs only. Guest tools means Nutanix Guest Tools, not VMware Tools. VM lists, VM Count and Top VMs also read the ESXi list, which is one extra request even when there are no ESXi clusters. The VMs stream can skip it when limited to AHV VMs, as the Data Protection dashboard does.
- **Recovery points aren't backups**: a recovery point is a snapshot on the cluster. The plugin can tell that backup software took one, because Nutanix names those recovery points for it, but not whether the software then copied the data to its own storage; that is reported by the backup software. Backup software usually replaces its recovery point on each run, so a timeframe longer than a day shows few older ones. Recovery points read a page for every 100. The out-of-the-box dashboards read them in two halves, and each half has about 12 seconds to read its pages, so a Prism Central with more than about 1,500 in the timeframe may not show them all.
- **Rate limits**: Prism Central limits API requests by its size. The VM and alert APIs allow as few as 2 requests a second on small deployments, so dashboards with many per-object tiles can load slowly.
- **Per-object performance requests**: cluster, host, storage container and VM performance are fetched with one request per object. Scope those tiles to the objects you need rather than to every host or VM. The Capacity dashboard's Storage Containers tile and the Storage Container Runway dashboard use Storage Container Usage instead, which reads every container at once, because a request per container timed out on a Prism Central with 87 containers.
- **Capacity runway is a projection**: runway figures draw a straight line through the past 30 days of history. Storage Container Runway uses six snapshots, taken 6 days apart, rather than the full history, because Prism Central is slow to return a month of history for many containers at once; on one Prism Central the growth rate came out within about 15% of a line through the full history. Prism Central takes longer to answer for longer windows (on one production Prism Central, 90 days of cluster statistics took 18 to 20 seconds and 180 days of storage container statistics up to 34), so longer windows time out. A one-off change, such as a large migration, skews them until it ages out of that history.
- **VMs outside the VM list**: Prism Central's VM statistics include VMs its VM list leaves out, such as the VMs that run Prism Central itself. Top VMs shows them as **Not in VM list**, followed by the start of their ID.
- **Filtering VMs by category**: Prism Central can't filter its VM list by category, so a tile filtered to a category reads every VM and keeps the matching ones. On large estates these tiles load more slowly than tiles filtered to a cluster.
- **Imported properties lag behind Prism Central**: properties stored with each object, such as a VM's on the VM perspective, are refreshed when objects are next imported, every 12 hours by default. The Cluster and Host perspectives read their properties and versions live, so they show an upgrade straight away.
