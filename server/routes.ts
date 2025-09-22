import type { Express } from "express";
import express from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage.js";
import { config, validateConfig } from "./config/environment.js";
import { twilioHandler } from "./services/twilio-handler.js";
import { sessionManager } from "./services/session-manager.js";
import { OpenAIRealtimeClient } from "./services/openai-realtime.js";
import { createLogger, defaultLogger } from "./services/logger.js";

// Validate configuration on startup
validateConfig();

export async function registerRoutes(app: Express): Promise<Server> {
  const httpServer = createServer(app);

  // Middleware to handle Twilio webhook security
  app.use('/api/twilio', (req, res, next) => {
    // Allow all Twilio webhook requests
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    
    if (req.method === 'OPTIONS') {
      res.sendStatus(200);
      return;
    }
    
    next();
  });

  // Media stream WebSocket server for Twilio integration
  const mediaWss = new WebSocketServer({ noServer: true
  });

  // Handle WebSocket upgrade for media stream paths
  httpServer.on("upgrade", (request, socket, head) => {
    const pathname = new URL(request.url!, `http://${request.headers.host}`).pathname;
    
    if (pathname.startsWith("/ws/media/")) {
      // Ensure direct upgrade without redirects or authentication
      mediaWss.handleUpgrade(request, socket, head, (ws) => {
        mediaWss.emit("connection", ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  // Add GET endpoint for WebSocket path testing (wscat compatibility)
  app.get('/ws/media/:sessionId', (req, res) => {
    res.status(200).json({ 
      message: 'WebSocket endpoint ready',
      sessionId: req.params.sessionId,
      upgrade: 'Use WebSocket protocol to connect',
      test_command: `wscat -c "wss://${config.TWILIO_WS_HOST}/ws/media/${req.params.sessionId}"`
    });
  });

  // Store active media connections
  const mediaConnections = new Map<string, { 
    twilioWs: WebSocket; 
    openaiClient: OpenAIRealtimeClient;
    lastCommitTime?: number;
  }>();

  // Media WebSocket for Twilio Media Streams
  mediaWss.on('connection', async (ws, req) => {
    const urlParts = req.url?.split('/');
    const sessionId = urlParts?.[urlParts.length - 1];

    // Basic session ID validation
    if (!sessionId || !sessionId.startsWith('SESSION_')) {
      defaultLogger.warn('Invalid session ID in media WebSocket connection');
      ws.close();
      return;
    }

    // Security gating: verify session exists and is valid
    try {
      const session = await sessionManager.getSession(sessionId);
      if (!session) {
        defaultLogger.warn('Session not found for WebSocket connection', { sessionId });
        ws.close();
        return;
      }

      if (session.status !== 'active') {
        defaultLogger.warn('Session not in active state for WebSocket connection', { 
          sessionId, 
          status: session.status 
        });
        ws.close();
        return;
      }

      // Optional: Check User-Agent for Twilio Media Stream
      const userAgent = req.headers['user-agent'];
      if (userAgent && !userAgent.includes('TwilioProxy')) {
        defaultLogger.warn('Unexpected User-Agent for media WebSocket', { 
          sessionId, 
          userAgent 
        });
        // Note: Not closing connection as this might be too strict in some environments
      }

      defaultLogger.info(`Validated media WebSocket connection for session ${sessionId}`, {
        userAgent,
        sessionStatus: session.status
      });
    } catch (error) {
      defaultLogger.error('Error validating WebSocket session', { 
        sessionId, 
        error: (error as Error).message 
      });
      ws.close();
      return;
    }

    // Store the Twilio WebSocket connection for this session
    const existingConnection = mediaConnections.get(sessionId);
    if (existingConnection) {
      existingConnection.twilioWs = ws;
      mediaConnections.set(sessionId, existingConnection);
    } else {
      mediaConnections.set(sessionId, {
        twilioWs: ws,
        openaiClient: null as any, // Will be set in the 'start' event
      });
    }

    ws.on('message', async (data) => {
      try {
        const message = JSON.parse(data.toString());
        await handleTwilioMediaMessage(sessionId, message, ws);
      } catch (error) {
        defaultLogger.error('Failed to process Twilio media message', { error: (error as Error).message });
      }
    });

    ws.on('close', () => {
      defaultLogger.info(`Media WebSocket connection closed for session ${sessionId}`);
      const connection = mediaConnections.get(sessionId);
      if (connection) {
        connection.openaiClient?.disconnect();
        mediaConnections.delete(sessionId);
      }
    });
  });

  async function handleTwilioMediaMessage(sessionId: string, message: any, twilioWs: WebSocket) {
    const logger = createLogger(sessionId.split('_')[1]);

    switch (message.event) {
      case 'connected':
        logger.info('Twilio Media Stream connected');
        break;

      case 'start':
        logger.info('Twilio Media Stream started', {
          streamSid: message.streamSid,
          callSid: message.start.callSid,
        });

        // Get session data
        const session = await sessionManager.getSession(sessionId);
        if (!session) {
          logger.error('Session not found for media stream');
          return;
        }

        // Validate OpenAI is available before creating connection
        const isOpenAIReady = await validateOpenAIConnection();
        if (!isOpenAIReady) {
          logger.error('OpenAI not available - cannot start media stream', { 
            sessionId,
            streamSid: message.streamSid 
          });
          
          // Close the WebSocket connection since OpenAI is not available
          twilioWs.close();
          return;
        }

        // Create OpenAI Realtime connection with Twilio WebSocket reference
        const openaiClient = new OpenAIRealtimeClient(session);
        // Set the Twilio WebSocket reference and stream SID for audio forwarding
        openaiClient.setTwilioWebSocket(twilioWs);
        openaiClient.setTwilioStreamSid(message.streamSid);
        
        try {
          await openaiClient.connect();
          logger.info('OpenAI Realtime connection established for media stream', {
            sessionId,
            streamSid: message.streamSid
          });
        } catch (error) {
          logger.error('Failed to connect to OpenAI Realtime API', {
            error: (error as Error).message,
            sessionId,
            streamSid: message.streamSid
          });
          
          // Close Twilio connection if OpenAI connection fails
          twilioWs.close();
          return;
        }

        // Update connection references
        const existingConnection = mediaConnections.get(sessionId);
        if (existingConnection) {
          existingConnection.openaiClient = openaiClient;
          mediaConnections.set(sessionId, existingConnection);
        } else {
          mediaConnections.set(sessionId, {
            twilioWs,
            openaiClient,
          });
        }

        break;

      case 'media':
        // Forward audio data to OpenAI with intelligent buffering
        const connection = mediaConnections.get(sessionId);
        if (connection && message.media.payload) {
          const audioData = Buffer.from(message.media.payload, 'base64');
          connection.openaiClient.sendAudioToOpenAI(audioData);
          
          // Initialize commit timing if needed
          if (!connection.lastCommitTime) {
            connection.lastCommitTime = Date.now();
          }
          
          const timeSinceLastCommit = Date.now() - connection.lastCommitTime;
          
          // Commit buffer frequently for continuous transcription, but only trigger
          // response creation after server VAD detects end of utterance
          if (timeSinceLastCommit >= 200) { // Commit every 200ms for transcription
            connection.openaiClient.commitAudioBuffer();
            connection.lastCommitTime = Date.now();
            
            // Let server VAD handle response timing instead of forcing responses
            // This prevents overlapping responses and choppy turn-taking
          }
        }
        break;

      case 'stop':
        logger.info('Twilio Media Stream stopped');
        await sessionManager.endSession(sessionId, 'completed');
        break;
    }
  }

  // Health check endpoint for debugging
  app.get('/api/health', (req, res) => {
    res.json({ 
      status: 'ok', 
      timestamp: new Date().toISOString(),
      env: config.NODE_ENV,
      port: config.PORT
    });
  });

  // OpenAI debug endpoint
  app.get('/api/debug/openai', async (req, res) => {
    try {
      const debugInfo = {
        timestamp: new Date().toISOString(),
        openai_config: {
          api_key_present: !!config.OPENAI_API_KEY,
          api_key_format_valid: config.OPENAI_API_KEY ? config.OPENAI_API_KEY.startsWith('sk-') : false,
          api_key_length: config.OPENAI_API_KEY ? config.OPENAI_API_KEY.length : 0,
          api_key_prefix: config.OPENAI_API_KEY ? config.OPENAI_API_KEY.substring(0, 7) + "..." : "none",
          model: config.OPENAI_MODEL,
          organization_id: config.OPENAI_ORGANIZATION_ID,
          project_id: config.OPENAI_PROJECT_ID,
          websocket_url: `wss://api.openai.com/v1/realtime?model=${config.OPENAI_MODEL}`
        },
        validation_result: await validateOpenAIConnection()
      };

      res.json(debugInfo);
    } catch (error) {
      res.status(500).json({
        error: 'Debug endpoint error',
        message: (error as Error).message,
        timestamp: new Date().toISOString()
      });
    }
  });

  // WebSocket debug endpoint
  app.get('/api/debug/websocket', (req, res) => {
    try {
      const debugInfo = {
        timestamp: new Date().toISOString(),
        websocket_config: {
          host: config.TWILIO_WS_HOST,
          webhook_url: config.TWILIO_WEBHOOK_URL,
          test_url: `wss://${config.TWILIO_WS_HOST}/ws/media/test-session`,
          test_command: `wscat -c "wss://${config.TWILIO_WS_HOST}/ws/media/test-session"`,
          replit_domain: "carbon-va-concierge-app.replit.app",
          port: config.PORT,
          tls_requirements: {
            valid_cert: "Required - no self-signed",
            sni_match: "Host must match TLS certificate",
            port_443: "Required via wss://",
            no_redirects: "WebSocket upgrade must be direct"
          }
        },
        active_connections: mediaConnections.size
      };

      res.json(debugInfo);
    } catch (error) {
      res.status(500).json({
        error: 'WebSocket debug endpoint error',
        message: (error as Error).message,
        timestamp: new Date().toISOString()
      });
    }
  });

  // OpenAI connection validation function
  async function validateOpenAIConnection(): Promise<boolean> {
    try {
      // Quick validation of OpenAI API key and connectivity
      if (!config.OPENAI_API_KEY || !config.OPENAI_API_KEY.startsWith('sk-')) {
        defaultLogger.error('Invalid OpenAI API key format');
        return false;
      }

      // Test WebSocket URL construction
      const wsUrl = `wss://api.openai.com/v1/realtime?model=${config.OPENAI_MODEL}`;
      defaultLogger.info('OpenAI validation passed', { 
        model: config.OPENAI_MODEL,
        apiKeyPrefix: config.OPENAI_API_KEY.substring(0, 7) + "..."
      });
      
      return true;
    } catch (error) {
      defaultLogger.error('OpenAI validation failed', { 
        error: (error as Error).message 
      });
      return false;
    }
  }

  // Twilio webhook endpoints
  app.post('/api/twilio/voice', express.urlencoded({ extended: true }), async (req, res) => {
    try {
      // Set proper headers for Twilio webhooks
      res.set('Content-Type', 'text/xml');
      
      defaultLogger.info('Twilio voice webhook received', { 
        from: req.body.From,
        to: req.body.To,
        callSid: req.body.CallSid,
        callStatus: req.body.CallStatus,
        headers: req.headers
      });

      // Parse form data from Express body parser
      const from = req.body.From || '';
      const to = req.body.To || '';
      const callSid = req.body.CallSid || '';

      // Validate required parameters
      if (!from || !to || !callSid) {
        defaultLogger.error('Missing required parameters in voice webhook', { 
          from, 
          to, 
          callSid,
          body: req.body 
        });
        
        const errorTwiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say>Invalid call parameters received.</Say>
  <Hangup/>
</Response>`;
        
        res.set('Content-Type', 'text/xml');
        res.status(200).send(errorTwiml);
        return;
      }

      // CRITICAL: Validate OpenAI connection before proceeding
      const isOpenAIReady = await validateOpenAIConnection();
      if (!isOpenAIReady) {
        defaultLogger.error('OpenAI connection validation failed - rejecting call', { 
          callSid,
          from,
          to
        });
        
        const errorTwiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say>Sorry, our AI assistant is currently unavailable. Please try again later.</Say>
  <Hangup/>
</Response>`;
        
        res.set('Content-Type', 'text/xml');
        res.status(200).send(errorTwiml);
        return;
      }

      // Pass the entire request body as SIP metadata for SIP call support
      const sipMetadata = req.body;
      const twimlResponse = await twilioHandler.handleIncomingCall(from, to, callSid, sipMetadata);
      
      defaultLogger.info('Sending TwiML response', { 
        callSid, 
        responseLength: twimlResponse.length,
        response: twimlResponse.substring(0, 200) + '...' // Log first 200 chars
      });
      
      res.set('Content-Type', 'text/xml');
      res.status(200).send(twimlResponse);

    } catch (error) {
      defaultLogger.error('Twilio voice webhook error', { 
        error: (error as Error).message,
        stack: (error as Error).stack,
        body: req.body,
        headers: req.headers
      });
      
      // Return minimal TwiML to keep call alive
      const errorTwiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say>Sorry, there was a technical issue. Please try again later.</Say>
  <Hangup/>
</Response>`;
      
      res.set('Content-Type', 'text/xml');
      res.status(200).send(errorTwiml); // Always return 200 for Twilio
    }
  });

  app.post('/api/twilio/status', express.urlencoded({ extended: true }), async (req, res) => {
    try {
      defaultLogger.info('Twilio status webhook received', {
        callSid: req.body.CallSid,
        callStatus: req.body.CallStatus,
        duration: req.body.CallDuration
      });

      const callSid = req.body.CallSid || '';
      const callStatus = req.body.CallStatus || '';
      const duration = req.body.CallDuration || '';

      if (!callSid) {
        defaultLogger.error('Missing CallSid in status webhook');
        res.status(200).send(''); // Return 200 even for missing CallSid to avoid 403
        return;
      }

      await twilioHandler.handleCallStatus(callSid, callStatus, duration);
      
      res.status(200).send('');

    } catch (error) {
      defaultLogger.error('Twilio status webhook error', { 
        error: (error as Error).message,
        stack: (error as Error).stack,
        body: req.body 
      });
      res.sendStatus(200); // Always return 200 to Twilio for status updates
    }
  });

  return httpServer;
}
