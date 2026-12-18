Monitor your [Qumulo](https://qumulo.com) clusters in SquaredUp: capacity, latency, client connections, the health of nodes and disks, how much space SMB shares and NFS exports use, which directories are closest to their quota, the state of snapshots, replication and Cloud Data Fabric portals, and which files are open or locked, using the [Qumulo REST API](https://docs.qumulo.com/rest-api-guide/).

## Before you start

- Each data source connects to one cluster. If you have several clusters, add a data source for each.
- For a cluster on a private network, add the data source through a SquaredUp relay agent. The relay agent machine must be able to reach the cluster on TCP port 8000, the Qumulo REST API port.
- The plugin doesn't connect to Qumulo Nexus.

## Create a role and an access token

The plugin signs in with a Qumulo access token. Qumulo recommends a service account with limited privileges for this, rather than a person's or an administrator's account. A token only works on the cluster that created it, so repeat these steps on each cluster.

### 1. Create a role

In the Qumulo Core Web UI, go to **Access > Role Management** and click **Create Role**. Name it, for example, `SquaredUp`, and select these privileges:

| Privilege | Used for |
| --- | --- |
| `PRIVILEGE_AD_READ` | Active Directory status |
| `PRIVILEGE_ANALYTICS_READ` | Performance and capacity history |
| `PRIVILEGE_CLUSTER_READ` | Nodes, disks and protection status |
| `PRIVILEGE_FS_ATTRIBUTES_READ` | Cluster capacity, and the space used by a share or export |
| `PRIVILEGE_FS_LOCK_READ` | File locks |
| `PRIVILEGE_LDAP_READ` | LDAP status |
| `PRIVILEGE_METRICS_READ` | Active Directory and LDAP latency |
| `PRIVILEGE_NETWORK_READ` | Client connections |
| `PRIVILEGE_NFS_EXPORT_READ` | NFS exports |
| `PRIVILEGE_PORTAL_GLOBAL_READ` | Data cached by spoke portals |
| `PRIVILEGE_PORTAL_HUB_READ` | Cloud Data Fabric portals from this cluster |
| `PRIVILEGE_PORTAL_SPOKE_READ` | Cloud Data Fabric portals to this cluster |
| `PRIVILEGE_QUOTA_READ` | Directory quotas |
| `PRIVILEGE_REPLICATION_SOURCE_READ` | Replication from this cluster |
| `PRIVILEGE_REPLICATION_TARGET_READ` | Replication to this cluster |
| `PRIVILEGE_ROLE_READ` | Roles and their members |
| `PRIVILEGE_SMB_FILE_HANDLE_READ` | Files that SMB clients have open |
| `PRIVILEGE_SMB_SESSION_READ` | SMB clients and users |
| `PRIVILEGE_SMB_SHARE_READ` | SMB shares |
| `PRIVILEGE_SNAPSHOT_POLICY_READ` | Snapshot policies |
| `PRIVILEGE_SNAPSHOT_READ` | Snapshots |
| `PRIVILEGE_TENANT_READ` | Tenants |

They are all read-only. Some have a similar name that ends in `WRITE`, so check that each one you select ends in `READ`.

If you leave one out, the data next to it is unavailable. Without `PRIVILEGE_CLUSTER_READ`, `PRIVILEGE_NFS_EXPORT_READ` or `PRIVILEGE_SMB_SHARE_READ`, importing objects also fails and the data source shows an error.

The built-in **Observers** role isn't enough by itself. It doesn't include `PRIVILEGE_METRICS_READ` or `PRIVILEGE_SMB_SESSION_READ`, and it allows more than the plugin needs.

### 2. Create an account

Go to **Access > Local Users & Groups** and create a user, for example `squaredup`. You can use an Active Directory account instead. Then go back to **Access > Role Management**, click **Add Member** next to the new role, and add the account.

### 3. Create the access token

As an administrator, create the token with the [`qq` command line](https://docs.qumulo.com/qq-cli-command-guide/auth/auth_create_access_token.html):

```bash
qq auth_create_access_token local:squaredup
```

For an Active Directory account, use `ad:squaredup`. Copy the token, which starts with `access-v1:`. Qumulo only shows it once.

Qumulo allows two tokens per account. See [Qumulo's access token guide](https://docs.qumulo.com/administrator-guide/connecting-to-external-services/creating-using-access-tokens-to-authenticate-external-services-qumulo-core.html) for expiry times and replacing a token.

## Configuration

| Field | Description |
| --- | --- |
| **Cluster address** | The cluster's DNS name or address, for example `https://qumulo.example.com`. Port 8000 is used unless the address includes a different port. |
| **Access token** | The access token created above. |

If the relay agent doesn't trust the cluster's certificate, for example because it is self-signed, turn on **Ignore certificate errors**.

When you save, the plugin checks that it can reach the cluster, that the token is accepted, and that the account has every privilege listed above. A warning names any that are missing.

## Troubleshooting

- **The "Connect to the cluster" check fails**: the cluster can't be reached. Check the **Cluster address**, that port 8000 is open from the relay agent machine, and the certificate setting above.
- **`Qumulo rejected the access token (HTTP 401)`**: the token is incomplete, expired, disabled, or from a different cluster.
- **`The access token's account doesn't have permission for this request (HTTP 403)`**: the message names the missing privilege. Add it to the account's role.

## What this plugin monitors

| Dashboard | Shows |
| --- | --- |
| **Overview** | Capacity, node health, the used capacity trend and the quotas nearest their limit. |
| **Performance** | Read, write and metadata latency, IOPS and throughput, and the latency and health of Active Directory and LDAP. |
| **Hardware** | Node and disk status, and how many more drives or nodes can fail before the cluster stops being operational. |
| **Connections** | Clients connected now, by node, protocol and IP address, and the files each SMB client has open. |
| **SMB Shares** | Every SMB share with its space used and quota, and the shares that have no quota. |
| **NFS Exports** | Every NFS export with its space used and quota, and the exports that have no quota. |
| **Quotas** | Every directory quota with its space used and limit. |
| **Snapshots** | Snapshot policies with their schedule and latest snapshot, every current snapshot, and the space snapshots use. |
| **Replication** | Relationships to and from this cluster, with their status, recovery point, progress and last error. |
| **Cloud Data Fabric** | Portals from this cluster (hub) and to this cluster (spoke), with their status, access, directories and cached data. |
| **File Locks** | Files and folders that SMB clients have open, with the user, and the locks that SMB and NFS clients hold. |
| **Directory Metadata** | The metadata set on the folders behind the shares and exports you select, and which keys they use. |
| **Access** | Tenants and the services each one allows, every role with its number of members, and the users and groups in each role. |
| **SMB Share**, **NFS Export** | One share or export: space used, quota, number of files and directories, and the metadata set on its folder. |

## Data streams

- **Active Directory Status** and **LDAP Status**: the server each node is connected to, and whether it has had recent errors.
- **AD and LDAP Latency**: average latency, requests and errors for each Active Directory and LDAP server.
- **Capacity History**: capacity used by data, snapshots and metadata over time.
- **Client Connections**: one row for each client connection, with its node, protocol and IP address.
- **Cluster Capacity**: current capacity of the cluster.
- **Directory Quotas**: one row for each directory quota, with its limit, usage and percentage used.
- **Directory Metadata**: the metadata keys and values set on the folder behind each share or export you select, with the share's name and path.
- **Disks**: one row for each disk slot, with its health, type, model and capacity.
- **File Locks**: one row for each lock of the type you choose, with its file, client and mode.
- **Hub Portals** and **Spoke Portals**: one row for each directory shared through a Cloud Data Fabric portal.
- **NFS Exports** and **SMB Shares**: one row for each export or share, with its path.
- **NFS Export Usage** and **SMB Share Usage**: space used, files and directories for the exports or shares you select.
- **Nodes**: one row for each node.
- **Node Health**: the health of the nodes you select. SquaredUp also uses it to show health on your **Node** objects, for example in a live diagram.
- **Performance**: latency, IOPS and throughput over time.
- **Protection Status**: how many more node and drive failures the cluster can sustain.
- **Roles**: one row for each role, with how many privileges it grants.
- **Role Members**: the users and groups in the roles you select.
- **Replication Sources** and **Replication Targets**: one row for each replication relationship from or to this cluster.
- **SMB Open Files**: one row for each file or folder an SMB client has open, with the user and access.
- **SMB Sessions**: one row for each open SMB session, with its client, user and number of open files.
- **Snapshots** and **Snapshot Policies**: one row for each snapshot or policy.
- **Tenants**: one row for each tenant, with the services it allows and its networks.
- **Version**: the Qumulo Core version and build.

## What gets indexed

| Object type | API source | Represents |
| --- | --- | --- |
| **Node** | `GET /v1/cluster/nodes/` | A node in the cluster. |
| **SMB Share** | `GET /v2/smb/shares/` | An SMB share. |
| **NFS Export** | `GET /v2/nfs/exports/` | An NFS export. |
| **Role** | `GET /v1/auth/roles/` | A role, so its members can be listed. |

## Known limitations

- **Space used by shares without a quota**: Qumulo doesn't include usage in its list of shares, so the **SMB Shares** and **NFS Exports** dashboards take it from the quota on the same folder. A share without its own quota shows no usage there. Select it to see its usage.
- **Performance history**: Qumulo keeps 24 hours of performance data, so longer timeframes aren't available. Values are averaged into at most 360 points.
- **Active Directory and LDAP latency**: Qumulo reports running totals, so the latency is an average over every request since it began counting. It isn't the latest value, and there is no history.
- **Client connections**: these are the connections open at that moment. Connections from a node to itself are left out. Any connection from SquaredUp is included, as a REST client.
- **Roles and tenants without their privileges**: without `PRIVILEGE_ROLE_READ` no roles are imported and the **Access** dashboard shows errors for roles. Without `PRIVILEGE_TENANT_READ` its **Tenants** tile shows an error. The rest of the plugin still works.
- **Home folder shares**: a share whose path ends in a variable such as `%U` shows the space used, contents and metadata of the folder that holds every user's folder.
- **File locks**: these are the locks held at that moment. Some applications, such as Notepad, close a file as soon as they have read it, so it shows no lock while it's on screen. An open folder is listed under **SMB Open Files**, but may have no lock.
- **Directory metadata for many shares**: SquaredUp asks Qumulo once for each share or export you select, so selecting hundreds at once is slow.
- **Directory metadata**: everyone who can open the dashboard can see it, so check it has nothing private in it, such as contact details.
- **Open files**: these are for SMB clients only, because Qumulo doesn't list open files for NFS.
- **Users of open files**: Qumulo doesn't record which client opened a file, only which user. The addresses shown are all those the user is connected from.
- **Spoke portals**: some versions of Qumulo Core, such as 7.10.0, don't report the hub cluster's name or the hub directory's path. The hub's address and the directory's ID are shown instead.
- **Replication**: object replication relationships, which copy to or from S3, aren't included.
- **Capacity units**: SquaredUp calculates TB and PB in multiples of 1,024, while Qumulo uses multiples of 1,000. A capacity that Qumulo shows as 3.39 PB appears as 3.01 PB. Percentages are the same in both.
- **Multiple clusters**: each dashboard shows one cluster.
