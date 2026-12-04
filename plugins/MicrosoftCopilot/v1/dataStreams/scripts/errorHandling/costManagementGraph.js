// Graph Cost Management returns 404 rather than an empty result when there's no usage to report
const apiError = (data && data.error) || {};
const codes = [apiError.code, apiError.innerError && apiError.innerError.code];

result =
    response.status === 404 && codes.includes("usageDataUnavailable")
        ? "No Copilot Credit usage was recorded for the selected period."
        : response.status === 403
          ? "Access denied. Grant the 'CopilotCostManagement.Read.All' application permission in Microsoft Entra ID."
          : apiError.message || "Request failed with HTTP " + response.status;
