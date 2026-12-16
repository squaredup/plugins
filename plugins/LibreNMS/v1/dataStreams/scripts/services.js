// list_services returns an array of arrays ([[svc, svc, ...]]), so flatten it first. service_param
// is deliberately never copied: it holds the check's command-line arguments and can contain credentials.
const first = (v) => (Array.isArray(v) ? v[0] : v);
const wantedDevices = ((context.config || {}).device || []).map((o) => String(first(o.rawId)));
const usable = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const isTrue = (v) => v === true || v === 1 || v === '1';
const toNumber = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v));
const names = { 0: 'OK', 1: 'Warning', 2: 'Critical' };

const flat = [].concat.apply([], (data && data.services) || []);

result = flat
    .filter((s) => s && (!wantedDevices.length || wantedDevices.indexOf(String(s.device_id)) >= 0))
    .map((s) => {
        const status = toNumber(s.service_status);
        return {
            serviceId: String(s.service_id),
            deviceId: String(s.device_id),
            service: usable(s.service_name) || usable(s.service_desc) || usable(s.service_type),
            serviceType: usable(s.service_type),
            status: status === null ? 'Unknown' : names[status] || 'Unknown',
            message: usable(s.service_message),
            ipAddress: usable(s.service_ip),
            lastChanged: toNumber(s.service_changed),
            ignored: isTrue(s.service_ignore),
            disabled: isTrue(s.service_disabled)
        };
    });
