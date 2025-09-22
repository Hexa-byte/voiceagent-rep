import twilio from "twilio";
import { config } from "../config/environment.js";
import { Logger, createLogger } from "./logger.js";
import { sessionManager } from "./session-manager.js";

const client = twilio(config.TWILIO_ACCOUNT_SID, config.TWILIO_AUTH_TOKEN);

export class TwilioHandler {
  private logger: Logger;

  constructor() {
    this.logger = createLogger();
  }

  generateIncomingCallTwiML(websocketUrl: string): string {
    const twiml = new twilio.twiml.VoiceResponse();

    // Start the stream to our WebSocket server
    const start = twiml.start();
    start.stream({
      url: websocketUrl,
      track: "both_tracks", // Send both incoming and outgoing audio
    });

    // Say a brief greeting while establishing the connection
    twiml.say({
      voice: "Polly.Joanna",
      language: "en-US",
    }, "Please hold while I connect you to our AI assistant.");

    return twiml.toString();
  }

  async handleIncomingCall(from: string, to: string, callSid: string, sipMetadata?: any): Promise<string> {
    try {
      this.logger.info('Incoming call received', { from, to, callSid });

      // Validate input parameters
      if (!from || !to || !callSid) {
        throw new Error(`Invalid call parameters: from=${from}, to=${to}, callSid=${callSid}`);
      }

      // Log SIP headers for debugging if present
      const sipHeaders = this.extractSipHeaders(sipMetadata);
      if (Object.keys(sipHeaders).length > 0) {
        this.logger.info('SIP headers received', { sipHeaders });
      }

      // Create session for the call
      const session = await sessionManager.createSession(from, to, callSid, sipMetadata);

      // Update session metadata with SIP call details
      const sessionMetadata = {
        callSid,
        from,
        to,
        callerType: 'sip',
        callerIdentity: from, // Use 'from' as caller identity
        sipDomainSid: sipMetadata?.SipDomainSid,
        sipHeaders: this.extractSipHeaders(sipMetadata)
      };

      await sessionManager.updateSession(session.sessionId, {
        metadata: sessionMetadata
      });

      // Generate WebSocket URL for this session
      // Always use wss for secure connections in production
      const wsProtocol = "wss";

      // Use the webhook URL host for WebSocket connections
      let wsHost: string;
      if (config.TWILIO_WEBHOOK_URL) {
        try {
          const url = new URL(config.TWILIO_WEBHOOK_URL);
          wsHost = url.host; // Just host, no path
        } catch {
          wsHost = "carbon-va-concierge-app.replit.app";
        }
      } else {
        wsHost = "carbon-va-concierge-app.replit.app";
      }

      const websocketUrl = `${wsProtocol}://${wsHost}/ws/media/${session.sessionId}`;

      this.logger.info(`Generated WebSocket URL for session ${session.sessionId}`, {
        websocketUrl,
        sessionId: session.sessionId,
        callSid,
      });

      return this.generateIncomingCallTwiML(websocketUrl);

    } catch (error) {
      this.logger.error("Failed to handle incoming call", {
        error: (error as Error).message,
        from,
        to,
        callSid,
      });

      // Return error TwiML
      const twiml = new twilio.twiml.VoiceResponse();
      twiml.say({
        voice: "Polly.Joanna",
        language: "en-US",
      }, "Sorry, we're experiencing technical difficulties. Please try again later.");
      twiml.hangup();
      return twiml.toString();
    }
  }

  async handleCallStatus(callSid: string, callStatus: string, duration?: string): Promise<void> {
    this.logger.info(`Call status update: ${callStatus}`, {
      callSid,
      callStatus,
      duration,
    });

    // Find session by call SID and update accordingly
    const activeSessions = await sessionManager.getActiveSessions();
    const session = activeSessions.find(s => s.metadata?.callSid === callSid);

    if (session) {
      if (callStatus === "completed") {
        await sessionManager.endSession(session.sessionId, "completed");
        this.logger.info(`Session ended for completed call`, {
          sessionId: session.sessionId,
          callSid,
          finalStatus: callStatus,
          callDuration: duration,
        });
      } else if (callStatus === "failed" || callStatus === "busy" || callStatus === "no-answer" || callStatus === "canceled") {
        await sessionManager.endSession(session.sessionId, "error");
        this.logger.info(`Session ended for terminated call`, {
          sessionId: session.sessionId,
          callSid,
          finalStatus: callStatus,
          callDuration: duration || '0',
        });
      }
    } else {
      this.logger.warn(`No session found for call ${callSid} with status ${callStatus}`);
    }
  }


  private extractSipHeaders(sipMetadata?: any): Record<string, string> {
    if (!sipMetadata) return {};

    const sipHeaders: Record<string, string> = {};

    // Extract SIP headers (prefixed with SipHeader_)
    Object.keys(sipMetadata).forEach(key => {
      if (key.startsWith("SipHeader_")) {
        const headerName = key.replace("SipHeader_", "");
        sipHeaders[headerName] = sipMetadata[key];
      }
    });

    return sipHeaders;
  }
}

export const twilioHandler = new TwilioHandler();