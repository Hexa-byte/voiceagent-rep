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

  async handleIncomingCall(from: string, to: string, callSid: string): Promise<string> {
    this.logger.info(`Incoming call from ${from} to ${to}`, {
      from,
      to,
      callSid,
    });

    try {
      // Create a new session for this call
      const session = await sessionManager.createSession(from);
      
      // Update session metadata with callSid for status tracking
      await sessionManager.updateSession(session.sessionId, {
        metadata: { callSid, from, to }
      });
      
      // Generate WebSocket URL for this session
      const wsProtocol = config.NODE_ENV === "production" ? "wss" : "ws";
      
      // Fix WebSocket URL construction to avoid path issues
      let wsHost: string;
      if (config.TWILIO_WEBHOOK_URL) {
        try {
          const url = new URL(config.TWILIO_WEBHOOK_URL);
          wsHost = url.host; // Just host, no path
        } catch {
          wsHost = `${config.HOST}:${config.PORT}`;
        }
      } else {
        wsHost = `${config.HOST}:${config.PORT}`;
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
      twiml.say("Sorry, we're experiencing technical difficulties. Please try again later.");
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

  async sendSMS(to: string, message: string): Promise<boolean> {
    try {
      const result = await client.messages.create({
        body: message,
        from: config.TWILIO_PHONE_NUMBER,
        to: to,
      });

      this.logger.success(`SMS sent successfully`, {
        to,
        messageSid: result.sid,
      });

      return true;
    } catch (error) {
      this.logger.error("Failed to send SMS", {
        error: (error as Error).message,
        to,
      });
      return false;
    }
  }

  validateWebhookSignature(signature: string, url: string, body: any): boolean {
    try {
      return twilio.validateRequest(
        config.TWILIO_AUTH_TOKEN,
        signature,
        url,
        body
      );
    } catch (error) {
      this.logger.warn("Webhook signature validation failed", {
        error: (error as Error).message,
      });
      return false;
    }
  }
}

export const twilioHandler = new TwilioHandler();
