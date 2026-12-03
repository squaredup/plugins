// Graph Cost Management returns 404 rather than an empty result when a user has no usage
const apiError = (data && data.error) || {};

result =
    response.status === 404 && apiError.code === "usageDataUnavailable"
        ? "No Copilot Credit usage was recorded for this user in this timeframe."
        : response.status === 403
          ? "Access denied. Grant the 'CopilotCostManagement.Read.All' application permission in Microsoft Entra ID."
          : apiError.message || "Request failed with HTTP " + response.status;
