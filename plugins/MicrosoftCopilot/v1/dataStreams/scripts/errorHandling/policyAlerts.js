// A policy with no alert setting returns 404
const apiError = (data && data.error) || {};

result =
    response.status === 404
        ? "No email alerts are set up for this spending policy."
        : response.status === 403
          ? "Access denied. Grant the 'CopilotCostManagement.Read.All' application permission in Microsoft Entra ID."
          : apiError.message || "Request failed with HTTP " + response.status;
