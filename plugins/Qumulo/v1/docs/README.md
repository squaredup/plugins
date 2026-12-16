Monitor your [Qumulo](https://qumulo.com) clusters in SquaredUp: how full each cluster is, the status of its nodes, and which directories are closest to their quota, using the [Qumulo REST API](https://docs.qumulo.com/rest-api-guide/).

## Before you start

- Each data source connects to one cluster. If you have several clusters, add a data source for each.
- For a cluster on a private network, add the data source through a SquaredUp relay agent. The relay agent machine must be able to reach the cluster on TCP port 8000, the Qumulo REST API port.
- The plugin doesn't connect to Qumulo Nexus.

## Create an access token

The plugin signs in with a Qumulo access token. Qumulo recommends a service account with limited privileges for this, rather than a person's or an administrator's account.

1. In the Qumulo Core Web UI, go to **Access > Local Users & Groups** and create a user, for example `squaredup`. You can use an Active Directory account instead.
2. Go to **Access > Role Management**, click **Add Member** next to **Observers**, and add the account. Observers is a built-in, read-only role.
3. As an administrator, create the token with the [`qq` command line](https://docs.qumulo.com/qq-cli-command-guide/auth/auth_create_access_token.html):

    ```bash
    qq auth_create_access_token local:squaredup
    ```

    For an Active Directory account, use `ad:squaredup`.
4. Copy the token, which starts with `access-v1:`. Qumulo only shows it once.

A token only works on the cluster that created it, so repeat these steps on each cluster. Qumulo allows two tokens per account. See [Qumulo's access token guide](https://docs.qumulo.com/administrator-guide/connecting-to-external-services/creating-using-access-tokens-to-authenticate-external-services-qumulo-core.html) for expiry times and replacing a token.

### Use a custom role instead of Observers

The account needs these privileges:

| Privilege | Used for |
| --- | --- |
| `PRIVILEGE_FS_ATTRIBUTES_READ` | Cluster capacity |
| `PRIVILEGE_CLUSTER_READ` | Nodes |
| `PRIVILEGE_QUOTA_READ` | Directory quotas |

## Configuration

| Field | Description |
| --- | --- |
| **Cluster address** | The cluster's DNS name or address, for example `https://qumulo.example.com`. Port 8000 is used unless the address includes a different port. |
| **Access token** | The access token created above. |

If the relay agent doesn't trust the cluster's certificate, for example because it is self-signed, turn on **Ignore certificate errors**.

When you save, the plugin checks that it can reach the cluster, that the token is accepted, and that the account can read capacity, nodes and quotas.

## Troubleshooting

- **The "Connect to the cluster" check fails**: the cluster can't be reached. Check the **Cluster address**, that port 8000 is open from the relay agent machine, and the certificate setting above.
- **`Qumulo rejected the access token (HTTP 401)`**: the token is incomplete, expired, disabled, or from a different cluster.
- **`The access token's account doesn't have permission for this request (HTTP 403)`**: add the account to the **Observers** role.

## What this plugin monitors

- **Capacity**: total, used, available and snapshot capacity of the cluster.
- **Nodes**: each node's status, model and serial number.
- **Quotas**: the limit and usage of every directory that has a quota.

The **Overview** dashboard shows all three, with the fullest quotas listed first.

## Data streams

- **Cluster Capacity**: current capacity of the cluster.
- **Directory Quotas**: one row for each directory quota, with its limit, usage and percentage used.
- **Nodes**: one row for each node.
- **Version**: the Qumulo Core version and build.

## What gets indexed

| Object type | API source | Represents |
| --- | --- | --- |
| **Node** | `GET /v1/cluster/nodes/` | A node in the cluster. |

## Known limitations

- **Capacity units**: SquaredUp calculates TB and PB in multiples of 1,024, while Qumulo uses multiples of 1,000. A capacity that Qumulo shows as 3.39 PB appears as 3.01 PB. Percentages are the same in both.
- **Current values only**: the plugin doesn't show history yet.
- **Shares**: SMB shares and NFS exports aren't included yet.
