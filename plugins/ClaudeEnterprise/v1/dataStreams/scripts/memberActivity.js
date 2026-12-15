// One row per member, rolled up over the timeframe. Each product reports in its own nested block,
// and once a member moves to Chat and Cowork unified their chat and Cowork activity is reported
// in chat_cowork_unified_metrics instead, so each total below adds both places.
const sum = (...values) => {
    const present = values.filter((v) => v != null && !isNaN(Number(v)));
    return present.length ? present.reduce((total, v) => total + Number(v), 0) : null;
};

result = (data?.data || []).map((r) => {
    const chat = r.chat_metrics || {};
    const unifiedChat = r.chat_cowork_unified_metrics?.chat || {};
    const unifiedSessions = r.chat_cowork_unified_metrics?.sessions || {};
    const code = r.claude_code_metrics?.core_metrics || {};
    const tools = Object.values(r.claude_code_metrics?.tool_actions || {});
    const cowork = r.cowork_metrics || {};
    const office = Object.values(r.office_metrics || {});

    const editsAccepted = sum(...tools.map((t) => t?.accepted_count));
    const editsRejected = sum(...tools.map((t) => t?.rejected_count));
    const editsDecided = (editsAccepted || 0) + (editsRejected || 0);

    return {
        memberId: r.user?.id ?? null,
        memberName: r.user?.email_address ?? r.user?.id ?? null,
        lastActivityDate: r.last_activity_date ?? null,
        chatMessages: sum(chat.message_count, unifiedChat.message_count),
        chatConversations: sum(chat.distinct_conversation_count, unifiedChat.distinct_conversation_count),
        projectsCreated: sum(chat.distinct_projects_created_count, unifiedChat.distinct_projects_created_count),
        artifactsCreated: sum(chat.distinct_artifacts_created_count, unifiedChat.distinct_artifacts_created_count),
        filesUploaded: sum(chat.distinct_files_uploaded_count, unifiedChat.distinct_files_uploaded_count),
        claudeCodeSessions: code.distinct_session_count ?? null,
        commits: code.commit_count ?? null,
        pullRequests: code.pull_request_count ?? null,
        linesAdded: code.lines_of_code?.added_count ?? null,
        linesRemoved: code.lines_of_code?.removed_count ?? null,
        editsAccepted,
        editsRejected,
        editAcceptRate: editsDecided ? (100 * (editsAccepted || 0)) / editsDecided : null,
        coworkSessions: sum(cowork.distinct_session_count, unifiedSessions.distinct_session_count),
        coworkMessages: sum(cowork.message_count, unifiedSessions.message_count),
        coworkActions: sum(cowork.action_count, unifiedSessions.action_count),
        officeMessages: sum(...office.map((o) => o?.message_count)),
        designMessages: r.design_metrics?.message_count ?? null,
        scienceMessages: r.science_metrics?.message_count ?? null,
        slackMessages: r.claude_tag_metrics?.active_message_count ?? null,
        webSearches: r.web_search_count ?? null,
        connectorCalls: sum(
            chat.connectors_used_count,
            unifiedChat.connectors_used_count,
            cowork.connectors_used_count,
            unifiedSessions.connectors_used_count,
            ...office.map((o) => o?.connectors_used_count)
        ),
        skillsUsed: sum(cowork.skills_used_count, unifiedSessions.skills_used_count, ...office.map((o) => o?.skills_used_count))
    };
});
