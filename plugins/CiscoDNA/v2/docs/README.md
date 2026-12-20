Cisco Catalyst Center (formerly Cisco DNA Center) manages campus switches, routers, wireless controllers and access points. This data source imports those network devices and their sites into SquaredUp, and reads live reachability, health and issues from the Catalyst Center Intent API.

## Before you start

- **Version:** Catalyst Center 2.3.7.6 or later. The device import, Device Health and Sites use the Assurance and site APIs added in that release.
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
| Site | Areas, buildings and floors from the Catalyst Center site hierarchy, named by their full path (for example `Global/Campus/Building 1/Floor 2`). |
| Network Device | Every device Catalyst Center manages: access points, wireless controllers, switches and routers, with family, role, model, software version, management IP, serial number and the site it is assigned to. |

Objects are refreshed every 12 hours. Live state such as reachability and health comes from data streams, not from the imported properties.

## Dashboards

| Dashboard | Shows |
| --- | --- |
| Overview | Network and client health scores, unreachable devices, active issues, health by device category, wireless client health, a map of building health, devices in poor health and wireless controller reachability. |
| Site | For one site and the sites below it: device count, average health, clients, devices by family and model, every device's health, and the site's issues. |
| Network Device | For one device: inventory details and reachability, health score, CPU, memory, clients and its issues. |

Select a device or site name in any table to open its dashboard.

- **Building Health map:** only buildings with a latitude and longitude in Catalyst Center appear. A building's color comes from its network health: 90% or more is healthy, below 70% is critical. Buildings with no health data are grey.
- **Health scores:** device health is Catalyst Center's Assurance score from 1 to 10 (1-3 poor, 4-7 fair, 8-10 good). Network and client health are the percentage of devices or clients in good health.

## Large inventories

Catalyst Center returns at most 500 devices per request. A tile that lists every device in a large inventory (several thousand access points) may not finish within SquaredUp's time limit for reading pages, especially through a relay agent. The dashboards avoid this by filtering at Catalyst Center (unreachable devices, devices in poor health, one site, one device).

- The **Site** dashboard for a site holding thousands of devices, such as `Global`, may show only part of the list.
- **Site Health** is one of Catalyst Center's slower APIs (several seconds per 50 sites), so use it on one tile per dashboard.
