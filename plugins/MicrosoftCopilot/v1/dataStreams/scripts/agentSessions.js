// One row per Copilot Studio session, read from the conversation transcripts Dataverse keeps in each
// environment. A transcript's content is a JSON log of the conversation's activities, and each session
// in it is summarised by a "SessionInfo" trace activity carrying its outcome, type, turn count and times.
// A transcript with no SessionInfo becomes one row from its "ConversationInfo" trace instead. Sessions
// from the Copilot Studio test pane are left out unless the tile asks for them.
const prop = (p) => (Array.isArray(p) ? p[0] : p);
const environment = context.objects[0] ?? {};
const includeTestChats = String(context.config?.includeTestChats) === "true";
const labelSuffix = "@OData.Community.Display.V1.FormattedValue";

const parseJson = (text) => {
    if (text && typeof text === "object") return text;
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
};

const toIso = (value) => {
    if (value === null || value === undefined || value === "") return null;
    // Activity timestamps are Unix seconds; SessionInfo times are ISO strings
    const date = typeof value === "number" ? new Date(value * 1000) : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

result = (data?.value ?? []).flatMap((transcript) => {
    const content = parseJson(transcript.content) ?? {};
    const metadata = parseJson(transcript.metadata) ?? {};
    const activities = Array.isArray(content.activities) ? content.activities : [];
    const traces = (valueType) => activities.filter((a) => a?.type === "trace" && a?.valueType === valueType);

    const conversationInfo = traces("ConversationInfo").pop()?.value ?? {};
    const isTest = conversationInfo.isDesignMode === true;
    if (isTest && !includeTestChats) return [];

    const channel = activities.find((a) => a?.channelId)?.channelId ?? null;
    const common = {
        environment: prop(environment.name),
        environmentId: prop(environment.rawId),
        agent:
            transcript[`_bot_conversationtranscriptid_value${labelSuffix}`] ?? metadata.BotName ?? null,
        agentId: transcript._bot_conversationtranscriptid_value ?? metadata.BotId ?? null,
        channel,
        isTest,
        transcriptId: transcript.conversationtranscriptid,
    };

    const sessions = traces("SessionInfo").map((a) => a.value ?? {});
    if (sessions.length === 0) {
        return [
            {
                ...common,
                sessionStart: toIso(transcript.conversationstarttime),
                sessionEnd: null,
                outcome: conversationInfo.lastSessionOutcome ?? null,
                outcomeReason: conversationInfo.lastSessionOutcomeReason ?? null,
                sessionType: null,
                turns: null,
            },
        ];
    }

    return sessions.map((session) => ({
        ...common,
        sessionStart: toIso(session.startTimeUtc) ?? toIso(transcript.conversationstarttime),
        sessionEnd: toIso(session.endTimeUtc),
        outcome: session.outcome ?? null,
        outcomeReason: session.outcomeReason ?? null,
        sessionType: session.type ?? null,
        turns: typeof session.turnCount === "number" ? session.turnCount : null,
    }));
});
