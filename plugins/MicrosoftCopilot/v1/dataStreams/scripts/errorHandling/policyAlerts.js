// A policy with no alert setting returns 404 itemNotFound; a policy that can't be found or read
// returns a plain 404
const apiError = (data && data.error) || {};
const codes = [apiError.code, apiError.innerError && apiError.innerError.code];

result =
    response.status === 404 && codes.includes("itemNotFound")
        ? "No email alerts are set up for this spending policy."
        : response.status === 404
          ? "The spending policy or its alert settings couldn't be found."
          : response.status === 403
            ? "Access denied. Grant the 'CopilotCostManagement.Read.All' application permission in Microsoft Entra ID."
            : apiError.message || "Request failed with HTTP " + response.status;
