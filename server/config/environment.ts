import dotenv from "dotenv";

dotenv.config();

export const config = {
  // Server Configuration
  PORT: parseInt(process.env.PORT || "5000", 10),
  HOST: process.env.HOST || "0.0.0.0",
  NODE_ENV: process.env.NODE_ENV || "development",

  // Twilio Configuration
  TWILIO_ACCOUNT_SID: process.env.TWILIO_ACCOUNT_SID || "",
  TWILIO_AUTH_TOKEN: process.env.TWILIO_AUTH_TOKEN || "",
  TWILIO_WEBHOOK_URL: process.env.TWILIO_WEBHOOK_URL || "https://carbon-va-concierge-app.replit.app",
  TWILIO_WS_HOST: process.env.TWILIO_WS_HOST || "carbon-va-concierge-app.replit.app", // Dedicated WebSocket host with proper TLS cert
  TWILIO_SIP_DOMAIN: process.env.TWILIO_SIP_DOMAIN || "carbs-va-sip.sip.twilio.com", // SIP domain for incoming calls

  // OpenAI Configuration
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || "",
  OPENAI_ORGANIZATION_ID: process.env.OPENAI_ORGANIZATION_ID || "org-jLa8YuuDlhJeMm5kpguvgpri",
  OPENAI_PROJECT_ID: process.env.OPENAI_PROJECT_ID || "proj_f6leLG2PqzEcvZUYwpJRHQxP",
  OPENAI_MODEL: "gpt-realtime", // OpenAI Realtime API model reference

  // Redis Configuration (optional)
  REDIS_URL: process.env.REDIS_URL || "",

  // System Configuration
  MAX_CONCURRENT_CALLS: parseInt(process.env.MAX_CONCURRENT_CALLS || "10", 10),
  LOG_LEVEL: process.env.LOG_LEVEL || "info",
  SESSION_SECRET: process.env.SESSION_SECRET || "default-session-secret",

  // Business Configuration
  BUSINESS_HOURS: process.env.BUSINESS_HOURS || "5-9PM dining, 9PM-2AM nightclub",
  BUSINESS_PHONE: process.env.BUSINESS_PHONE || "(312) 555-1234",
  BUSINESS_LOCATION: process.env.BUSINESS_LOCATION || "1204 W Lake St",
  BUSINESS_TIMEZONE: process.env.BUSINESS_TIMEZONE || "America/Chicago",

  // System Prompt
  SYSTEM_PROMPT: process.env.SYSTEM_PROMPT || `You are a reservations concierge. Use tools for facts; never guess availability. Ask for one missing detail at a time. Keep replies under 2 sentences. Timezone: America/Chicago. Confirm date, time, party, name, phone before booking.
Business hours: 5-9PM dining, 9PM-2AM nightclub. Location: 1204 W Lake St. Phone: (312) 555-1234.`,
};

// Validation
const requiredEnvVars = ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "OPENAI_API_KEY"];
// Note: TWILIO_PHONE_NUMBER is optional for SIP-only deployments

export function validateConfig() {
  const missing = requiredEnvVars.filter(key => !config[key as keyof typeof config]);
  
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }
}
