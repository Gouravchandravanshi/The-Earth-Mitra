// Sends WhatsApp authentication-template messages through the Meta WhatsApp Cloud API.
// Required env: WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_ACCESS_TOKEN.
// Optional env: WHATSAPP_OTP_TEMPLATE (default "login_otp"), WHATSAPP_OTP_LANGUAGE (default "en"),
// WHATSAPP_GRAPH_VERSION (falls back to META_GRAPH_VERSION, then v23.0).

function whatsappConfig(env = process.env) {
  const phoneNumberId = (env.WHATSAPP_PHONE_NUMBER_ID || "").trim();
  const accessToken = (env.WHATSAPP_ACCESS_TOKEN || "").trim();
  if (!phoneNumberId || !accessToken) return null;
  return {
    phoneNumberId,
    accessToken,
    template: (env.WHATSAPP_OTP_TEMPLATE || "login_otp").trim(),
    language: (env.WHATSAPP_OTP_LANGUAGE || "en").trim(),
    graphVersion: (env.WHATSAPP_GRAPH_VERSION || env.META_GRAPH_VERSION || "v23.0").trim(),
  };
}

// Authentication templates carry the code in the body and in the copy-code / one-tap button.
function otpTemplatePayload(to, code, config) {
  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "template",
    template: {
      name: config.template,
      language: { code: config.language },
      components: [
        { type: "body", parameters: [{ type: "text", text: code }] },
        { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] },
      ],
    },
  };
}

async function sendOtp(to, code, { config = whatsappConfig(), fetchImpl = fetch } = {}) {
  if (!config) {
    const error = new Error("WhatsApp sign-in is not configured.");
    error.status = 503;
    throw error;
  }
  const url = `https://graph.facebook.com/${config.graphVersion}/${encodeURIComponent(config.phoneNumberId)}/messages`;
  const response = await fetchImpl(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(otpTemplatePayload(to, code, config)),
  });
  if (!response.ok) {
    let detail = "";
    try {
      const body = await response.json();
      // Log Meta's error code and message only; never the token or the OTP.
      detail = body?.error ? ` code=${body.error.code} ${body.error.message || ""}` : "";
    } catch { /* body was not JSON */ }
    const error = new Error(`WhatsApp delivery failed with status ${response.status}.${detail}`);
    error.status = 502;
    throw error;
  }
  return true;
}

module.exports = { whatsappConfig, otpTemplatePayload, sendOtp };
