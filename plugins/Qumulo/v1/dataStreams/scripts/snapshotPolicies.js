const WEEK = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const pad = (n) => String(n ?? 0).padStart(2, '0');
const time = (hour, minute) => `${pad(hour)}:${pad(minute)}`;

// Qumulo's API guide says these are full names such as SUNDAY, but clusters return SUN.
const days = (list) => {
    const given = (list || []).map((d) => String(d).toUpperCase());
    const chosen = WEEK.filter((d) => given.some((g) => g.startsWith(d)));

    if (chosen.length === WEEK.length || given.includes('EVERY_DAY')) {
        return 'every day';
    }

    return chosen.length ? `on ${chosen.map((d) => d[0] + d.slice(1).toLowerCase()).join(', ')}` : 'on unknown days';
};

// Qumulo uses day 128 to mean the last day of the month.
const dayOfMonth = (day) => (day === 128 ? 'the last day' : `day ${day}`);

const describe = (s) => {
    switch (s.frequency) {
        case 'SCHEDULE_HOURLY_OR_LESS': {
            const unit = s.fire_every_interval === 'FIRE_IN_HOURS' ? 'hour' : 'minute';
            const every = s.fire_every === 1 ? `Every ${unit}` : `Every ${s.fire_every} ${unit}s`;

            return `${every} from ${time(s.window_start_hour, s.window_start_minute)} to ${time(s.window_end_hour, s.window_end_minute)}, ${days(s.on_days)}`;
        }
        case 'SCHEDULE_DAILY_OR_WEEKLY':
            return `At ${time(s.hour, s.minute)}, ${days(s.on_days)}`;
        case 'SCHEDULE_MONTHLY':
            return `At ${time(s.hour, s.minute)} on ${dayOfMonth(s.day_of_month)} of each month`;
        case 'SCHEDULE_YEARLY':
            return `At ${time(s.hour, s.minute)} on ${dayOfMonth(s.day_of_month)} of ${MONTHS[s.month_of_year - 1] || `month ${s.month_of_year}`}`;
        default:
            return s.frequency || null;
    }
};

// "5days" becomes "5 days". An empty value and "never" both mean that snapshots don't expire.
const keepFor = (ttl) => (!ttl || ttl === 'never' ? 'Forever' : ttl.replace(/^(\d+)\s*/, '$1 ').replace(/^1 (\w+?)s$/, '1 $1'));

result = (data?.entries || []).map((p) => {
    const schedule = p.schedule?.creation_schedule || {};

    return {
        id: p.id,
        name: p.policy_name,
        path: p.source_file_path || null,
        enabled: p.enabled,
        schedule: describe(schedule),
        timezone: schedule.timezone || null,
        keepFor: keepFor(p.schedule?.expiration_time_to_live),
        locked: Boolean(p.lock_key || p.lock_key_ref)
    };
});
