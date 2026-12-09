// The policy's alert setting and its recipients are separate requests. The first page reads
// the setting and carries it in the paging context's URL fragment (never sent; preRequest.js
// removes it) to the recipients request, which returns the combined row.
const incoming = context.pagingContext ? new URL(context.pagingContext) : null;
const carried = incoming && incoming.hash ? JSON.parse(decodeURIComponent(incoming.hash.slice(1))) : null;

if (!carried) {
    const thresholds = ((data && data.thresholds) || []).map((t) =>
        String(t["@odata.type"] ?? "").includes("percentage") ? `${t.value}%` : `${t.value} credits`,
    );
    const setting = { isEnabled: data && data.isEnabled === true, thresholds, recipients: [] };
    const recipientsUrl = `https://${url.host}${url.pathname}/recipients`;
    pagingContext = `${recipientsUrl}#${encodeURIComponent(JSON.stringify(setting))}`;
    result = [];
} else {
    const recipients = [
        ...carried.recipients,
        ...((data && data.value) || []).map((u) => u.displayName || u.userPrincipalName || u.id),
    ];
    const nextLink = data && data["@odata.nextLink"];
    if (nextLink) {
        pagingContext = `${nextLink}#${encodeURIComponent(JSON.stringify({ ...carried, recipients }))}`;
        result = [];
    } else {
        pagingContext = undefined;
        result = [
            {
                isEnabled: carried.isEnabled,
                thresholds: carried.thresholds,
                recipients,
            },
        ];
    }
}
