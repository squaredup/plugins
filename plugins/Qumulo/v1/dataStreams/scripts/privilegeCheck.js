// Keep this list the same as the one in docs/README.md.
const NEEDED = [
    'PRIVILEGE_AD_READ',
    'PRIVILEGE_ANALYTICS_READ',
    'PRIVILEGE_CLUSTER_READ',
    'PRIVILEGE_FS_ATTRIBUTES_READ',
    'PRIVILEGE_FS_LOCK_READ',
    'PRIVILEGE_LDAP_READ',
    'PRIVILEGE_METRICS_READ',
    'PRIVILEGE_NETWORK_READ',
    'PRIVILEGE_NFS_EXPORT_READ',
    'PRIVILEGE_PORTAL_GLOBAL_READ',
    'PRIVILEGE_PORTAL_HUB_READ',
    'PRIVILEGE_PORTAL_SPOKE_READ',
    'PRIVILEGE_QUOTA_READ',
    'PRIVILEGE_REPLICATION_SOURCE_READ',
    'PRIVILEGE_REPLICATION_TARGET_READ',
    'PRIVILEGE_ROLE_READ',
    'PRIVILEGE_SMB_FILE_HANDLE_READ',
    'PRIVILEGE_SMB_SESSION_READ',
    'PRIVILEGE_SMB_SHARE_READ',
    'PRIVILEGE_SNAPSHOT_POLICY_READ',
    'PRIVILEGE_SNAPSHOT_READ',
    'PRIVILEGE_TENANT_READ'
];

const missing = NEEDED.filter((p) => !(data.privileges || []).includes(p));

if (missing.length) {
    throw new Error(`Add these privileges to the account's role: ${missing.join(', ')}`);
}

result = [{ name: data.name }];
