Cisco Catalyst Center (formerly Cisco DNA Center) manages campus switches, routers, wireless controllers and access points. This data source imports those network devices and their sites into SquaredUp, and reads live reachability, health and issues from the Catalyst Center Intent API.

## Before you start

- **Account:** a Catalyst Center user with the **OBSERVER-ROLE** is enough; the data source only reads. Create one under **System > Users & Roles > User Management**.
- **Network access:** Catalyst Center is usually on a private network. Install a [SquaredUp relay agent](https://docs.squaredup.com/data-sources/relay-agent) on a server that can reach it over HTTPS, and select that agent when you add the data source. The Cisco DNA data source's relay agent works.
- **Certificates:** if Catalyst Center uses a self-signed or internal certificate (most do), turn on **Ignore certificate errors** when adding the data source, or trust the issuing CA on the relay agent's server. Without one of these, sign-in fails. The earlier Cisco DNA data source ignored certificate errors without asking, so a server that worked there may need this option here.

## Configure the data source

| Field | Description |
| --- | --- |
| Server URL | The address of the Catalyst Center web UI, for example `https://catalyst-center.example.com`. Use the cluster's virtual IP or host name. |
| Username | The Catalyst Center account name. |
| Password | The account's password. |

SquaredUp signs in with these credentials at `/dna/system/api/v1/auth/token` and sends the session token Catalyst Center returns with each request. Tokens are renewed automatically when they expire.

## What is imported

| Object type | Source |
| --- | --- |
| Site | Areas, buildings and floors from the Catalyst Center site hierarchy, named by their full path (for example `Global/Campus/Building 1/Floor 2`). Needs Catalyst Center 2.3.7.6 or later; on older releases this step is skipped with a warning. |
| Network Device | Every device in the Catalyst Center inventory: access points, wireless controllers, switches and routers, with family, role, model, software version, management IP and serial number. |

Objects are refreshed every 12 hours. Live state such as reachability and health comes from data streams, not from the imported properties.

## Large inventories

Catalyst Center returns at most 500 devices per request. A tile that lists every device in a large inventory (several thousand access points) may not finish within SquaredUp's time limit for reading pages, especially through a relay agent. Filter the **Network Devices** stream by family or reachability, or use the imported objects, for estate-wide counts.
