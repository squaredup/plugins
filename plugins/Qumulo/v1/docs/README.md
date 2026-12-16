Monitor your [Qumulo](https://qumulo.com) clusters in SquaredUp: capacity, latency, client connections, the health of nodes and disks, how much space SMB shares and NFS exports use, and which directories are closest to their quota, using the [Qumulo REST API](https://docs.qumulo.com/rest-api-guide/).

## Before you start

- Each data source connects to one cluster. If you have several clusters, add a data source for each.
- For a cluster on a private network, add the data source through a SquaredUp relay agent. The relay agent machine must be able to reach the cluster on TCP port 8000, the Qumulo REST API port.
- The plugin doesn't connect to Qumulo Nexus.

## Create an access token

The plugin signs in with a Qumulo access token. Qumulo recommends a service account with limited privileges for this, rather than a person's or an administrator's account.

1. In the Qumulo Core Web UI, go to **Access > Local Users & Groups** and create a user, for example `squaredup`. You can use an Active Directory account instead.
2. Go to **Access > Role Management**, click **Add Member** next to **Observers**, and add the account. Observers is a built-in, read-only role.
3. To see Active Directory and LDAP latency, also create a role with the `PRIVILEGE_METRICS_READ` privilege and add the account to it. Observers doesn't include this privilege. Everything else works without it.
4. As an administrator, create the token with the [`qq` command line](https://docs.qumulo.com/qq-cli-command-guide/auth/auth_create_access_token.html):

    ```bash
    qq auth_create_access_token local:squaredup
    ```

    For an Active Directory account, use `ad:squaredup`.
5. Copy the token, which starts with `access-v1:`. Qumulo only shows it once.

A token only works on the cluster that created it, so repeat these steps on each cluster. Qumulo allows two tokens per account. See [Qumulo's access token guide](https://docs.qumulo.com/administrator-guide/connecting-to-external-services/creating-using-access-tokens-to-authenticate-external-services-qumulo-core.html) for expiry times and replacing a token.

### Use a custom role instead of Observers

The account needs these privileges. All except `PRIVILEGE_METRICS_READ` are part of Observers.

| Privilege | Used for |
| --- | --- |
| `PRIVILEGE_FS_ATTRIBUTES_READ` | Cluster capacity, and the space used by a share or export |
| `PRIVILEGE_CLUSTER_READ` | Nodes, disks and protection status |
| `PRIVILEGE_ANALYTICS_READ` | Performance and capacity history |
| `PRIVILEGE_SMB_SHARE_READ` | SMB shares |
| `PRIVILEGE_NFS_EXPORT_READ` | NFS exports |
| `PRIVILEGE_QUOTA_READ` | Directory quotas |
| `PRIVILEGE_NETWORK_READ` | Client connections |
| `PRIVILEGE_AD_READ` | Active Directory status |
| `PRIVILEGE_LDAP_READ` | LDAP status |
| `PRIVILEGE_METRICS_READ` | Active Directory and LDAP latency |

## Configuration

| Field | Description |
| --- | --- |
| **Cluster address** | The cluster's DNS name or address, for example `https://qumulo.example.com`. Port 8000 is used unless the address includes a different port. |
| **Access token** | The access token created above. |

If the relay agent doesn't trust the cluster's certificate, for example because it is self-signed, turn on **Ignore certificate errors**.

When you save, the plugin checks that it can reach the cluster, that the token is accepted, and that the account can read capacity, nodes, quotas, SMB shares, NFS exports and metrics.

## Troubleshooting

- **The "Connect to the cluster" check fails**: the cluster can't be reached. Check the **Cluster address**, that port 8000 is open from the relay agent machine, and the certificate setting above.
- **`Qumulo rejected the access token (HTTP 401)`**: the token is incomplete, expired, disabled, or from a different cluster.
- **`The access token's account doesn't have permission for this request (HTTP 403)`**: add the account to the **Observers** role. If the message names `PRIVILEGE_METRICS_READ`, the account also needs a role with that privilege.

## What this plugin monitors

| Dashboard | Shows |
| --- | --- |
| **Overview** | Capacity, node health, the used capacity trend and the quotas nearest their limit. |
| **Performance** | Read, write and metadata latency, IOPS and throughput, and the latency and health of Active Directory and LDAP. |
| **Hardware** | Node and disk status, and how many more drives or nodes can fail before the cluster stops being operational. |
| **Connections** | Clients connected now, by node, protocol and IP address. |
| **SMB Shares** | Every SMB share with its space used and quota, and the shares that have no quota. |
| **NFS Exports** | Every NFS export with its space used and quota, and the exports that have no quota. |
| **Quotas** | Every directory quota with its space used and limit. |
| **SMB Share**, **NFS Export** | One share or export: space used, quota, number of files and directories. |

## Data streams

- **Active Directory Status** and **LDAP Status**: the server each node is connected to, and whether it has had recent errors.
- **AD and LDAP Latency**: average latency, requests and errors for each Active Directory and LDAP server.
- **Capacity History**: capacity used by data, snapshots and metadata over time.
- **Client Connections**: one row for each client connection, with its node, protocol and IP address.
- **Cluster Capacity**: current capacity of the cluster.
- **Directory Quotas**: one row for each directory quota, with its limit, usage and percentage used.
- **Disks**: one row for each disk slot, with its health, type, model and capacity.
- **NFS Exports** and **SMB Shares**: one row for each export or share, with its path.
- **NFS Export Usage** and **SMB Share Usage**: space used, files and directories for the exports or shares you select.
- **Nodes**: one row for each node.
- **Performance**: latency, IOPS and throughput over time.
- **Protection Status**: how many more node and drive failures the cluster can sustain.
- **Version**: the Qumulo Core version and build.

## What gets indexed

| Object type | API source | Represents |
| --- | --- | --- |
| **Node** | `GET /v1/cluster/nodes/` | A node in the cluster. |
| **SMB Share** | `GET /v2/smb/shares/` | An SMB share. |
| **NFS Export** | `GET /v2/nfs/exports/` | An NFS export. |

## Known limitations

- **Space used by shares without a quota**: Qumulo doesn't include usage in its list of shares, so the **SMB Shares** and **NFS Exports** dashboards take it from the quota on the same folder. A share without its own quota shows no usage there. Select it to see its usage.
- **Performance history**: Qumulo keeps 24 hours of performance data, so longer timeframes aren't available. Values are averaged into at most 360 points.
- **Active Directory and LDAP latency**: Qumulo reports running totals, so the latency is an average over every request since it began counting. It isn't the latest value, and there is no history.
- **Client connections**: these are the connections open at that moment. Connections from a node to itself are left out. Any connection from SquaredUp is included, as a REST client.
- **Capacity units**: SquaredUp calculates TB and PB in multiples of 1,024, while Qumulo uses multiples of 1,000. A capacity that Qumulo shows as 3.39 PB appears as 3.01 PB. Percentages are the same in both.
- **Multiple clusters**: each dashboard shows one cluster.
