import OpenAI from "openai";
import WebSocket from "ws";
import { config } from "../config/environment.js";
import { Logger } from "./logger.js";
import { SessionData } from "./session-manager.js";
import { FunctionCalling } from "./function-calling.js";
import { AudioConverter } from "./audio-converter.js";

const openai = new OpenAI({
  apiKey: config.OPENAI_API_KEY,
  organization: config.OPENAI_ORGANIZATION_ID,
  project: config.OPENAI_PROJECT_ID,
});

export class OpenAIRealtimeClient {
  private ws: WebSocket | null = null;
  private logger: Logger;
  private session: SessionData;
  private functionCalling: FunctionCalling;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 3;
  private twilioWs: WebSocket | null = null;
  private twilioStreamSid: string | null = null;
  // Audio queue for serialized outbound delivery
  private audioQueue: Buffer[] = [];
  private isProcessingQueue = false;
  private keepaliveInterval: NodeJS.Timeout | null = null;
  private keepaliveIntervalMs = 10000; // Send keepalive every 10 seconds

  constructor(session: SessionData) {
    this.session = session;
    this.logger = session.logger;
    this.functionCalling = new FunctionCalling(this.logger);
  }

  setTwilioWebSocket(twilioWs: WebSocket): void {
    this.twilioWs = twilioWs;
    this.logger.info("Twilio WebSocket reference set for audio forwarding");
  }

  setTwilioStreamSid(streamSid: string): void {
    this.twilioStreamSid = streamSid;
    this.logger.info("Twilio stream SID set", { streamSid });
  }

  async connect(): Promise<void> {
    try {
      this.logger.info("Connecting to OpenAI Realtime API", {
        model: config.OPENAI_MODEL,
        apiKeyLength: config.OPENAI_API_KEY ? config.OPENAI_API_KEY.length : 0,
        orgId: config.OPENAI_ORGANIZATION_ID,
        projectId: config.OPENAI_PROJECT_ID
      });

      // Validate API key format
      if (!config.OPENAI_API_KEY || !config.OPENAI_API_KEY.startsWith('sk-')) {
        throw new Error("Invalid OpenAI API key format. Must start with 'sk-'");
      }

      // Construct proper Realtime API URL with model parameter
      const wsUrl = `wss://api.openai.com/v1/realtime?model=${config.OPENAI_MODEL}`;
      this.logger.info("WebSocket URL constructed", { wsUrl });

      this.ws = new WebSocket(wsUrl, {
        headers: {
          "Authorization": `Bearer ${config.OPENAI_API_KEY}`,
          "OpenAI-Beta": "realtime=v1",
        },
        // Add WebSocket protocol for proper negotiation
        perMessageDeflate: false,
      });

      this.ws.on("open", () => {
        this.logger.success("OpenAI Realtime API connection established", {
          readyState: this.ws?.readyState,
          url: wsUrl
        });
        this.sendSessionConfig();
        this.reconnectAttempts = 0;
      });

      this.ws.on("message", (data) => {
        this.handleOpenAIMessage(data);
      });

      this.ws.on("error", (error) => {
        this.logger.error("OpenAI WebSocket error", {
          error: error.message,
          stack: error.stack,
          wsUrl,
          apiKeyPrefix: config.OPENAI_API_KEY?.substring(0, 7) + "..."
        });
      });

      this.ws.on("close", (code, reason) => {
        this.logger.warn("OpenAI WebSocket connection closed", {
          code,
          reason: reason.toString(),
          wasConnected: this.reconnectAttempts === 0
        });
        this.attemptReconnect();
      });

      // Add connection timeout
      setTimeout(() => {
        if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
          this.logger.error("OpenAI connection timeout after 10 seconds");
          this.ws.terminate();
        }
      }, 10000);

    } catch (error) {
      this.logger.error("Failed to connect to OpenAI Realtime API", {
        error: (error as Error).message,
        stack: (error as Error).stack,
        model: config.OPENAI_MODEL
      });
      throw error;
    }
  }

  private sendSessionConfig(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.logger.error("Cannot send session config - WebSocket not open", {
        readyState: this.ws?.readyState
      });
      return;
    }

    const sessionConfig = {
      type: "session.update",
      session: {
        modalities: ["text", "audio"],
        instructions: config.SYSTEM_PROMPT,
        voice: "alloy",
        input_audio_format: "pcm16", // Ensure input is PCM16
        output_audio_format: "pcm16", // Ensure output is PCM16
        // Explicitly specify sample rates for proper audio conversion
        // OpenAI expects 24kHz for input, but Twilio streams at 8kHz or 16kHz.
        // We will convert Twilio's 8kHz (or 16kHz) to 24kHz for OpenAI.
        input_audio_sample_rate: 24000,
        output_audio_sample_rate: 24000, // OpenAI will send back 24kHz PCM16
        input_audio_transcription: {
          model: "whisper-1",
        },
        turn_detection: {
          type: "server_vad",
          threshold: 0.5,
          prefix_padding_ms: 300,
          silence_duration_ms: 500,
        },
        tools: this.functionCalling.getFunctionDefinitions(),
        tool_choice: "auto",
        temperature: 0.8,
        max_response_output_tokens: 4096,
      },
    };

    try {
      this.ws.send(JSON.stringify(sessionConfig));
      this.logger.info("Session configuration sent to OpenAI", {
        model: config.OPENAI_MODEL,
        toolCount: this.functionCalling.getFunctionDefinitions().length,
        configSize: JSON.stringify(sessionConfig).length
      });
    } catch (error) {
      this.logger.error("Failed to send session configuration", {
        error: (error as Error).message,
        wsReadyState: this.ws.readyState
      });
    }
  }

  private handleOpenAIMessage(data: WebSocket.Data): void {
    try {
      const message = JSON.parse(data.toString());

      // Log all messages in debug mode for troubleshooting
      this.logger.info("OpenAI message received", {
        type: message.type,
        messageSize: data.toString().length,
        timestamp: new Date().toISOString()
      });

      switch (message.type) {
        case "session.created":
          this.logger.success("OpenAI session created successfully", {
            sessionId: message.session.id,
            model: message.session.model,
            modalities: message.session.modalities
          });
          break;

        case "session.updated":
          this.logger.info("OpenAI session updated", {
            sessionId: message.session.id
          });
          break;

        case "conversation.item.created":
          if (message.item.type === "message" && message.item.role === "assistant") {
            this.logger.info("AI response generated", {
              itemId: message.item.id,
              role: message.item.role
            });
          }
          break;

        case "response.audio.delta":
          // Handle streaming audio from OpenAI
          this.logger.info("Audio delta received", {
            deltaSize: message.delta?.length || 0,
            hasContent: !!message.delta
          });
          this.forwardAudioToTwilio(message.delta);
          break;

        case "response.audio.done":
          this.logger.info("Audio response completed");
          break;

        case "conversation.item.input_audio_transcription.completed":
          const transcript = message.transcript;
          this.logger.info("User input transcribed", {
            transcript,
            itemId: message.item_id
          });
          this.session.lastActivity = `User said: ${transcript}`;
          break;

        case "response.function_call_arguments.delta":
          this.logger.info("Function call arguments delta", {
            callId: message.call_id,
            name: message.name,
            delta: message.delta
          });
          break;

        case "response.function_call_arguments.done":
          this.logger.info("Function call arguments complete", {
            callId: message.call_id,
            name: message.name,
            argsLength: message.arguments?.length || 0
          });
          this.handleFunctionCall(message);
          break;

        case "error":
          this.logger.error("OpenAI API error", {
            error: message.error,
            code: message.error?.code,
            message: message.error?.message,
            type: message.error?.type
          });
          break;

        case "response.created":
          this.logger.info("OpenAI response created", {
            responseId: message.response.id
          });
          break;

        case "response.done":
          this.logger.info("OpenAI response completed", {
            responseId: message.response.id,
            status: message.response.status
          });
          break;

        default:
          this.logger.info("Unhandled OpenAI message type", {
            type: message.type,
            fullMessage: message
          });
      }

    } catch (error) {
      this.logger.error("Failed to parse OpenAI message", {
        error: (error as Error).message,
        rawData: data.toString().substring(0, 500) + "...",
        dataLength: data.toString().length
      });
    }
  }

  private async handleFunctionCall(message: any): Promise<void> {
    const { call_id, name, arguments: args } = message;

    try {
      const parsedArgs = JSON.parse(args);
      this.logger.info(`Function call: ${name}`, { args: parsedArgs });

      const result = await this.functionCalling.executeFunction(name, parsedArgs);

      // Send function result back to OpenAI
      const functionResult = {
        type: "conversation.item.create",
        item: {
          type: "function_call_output",
          call_id,
          output: JSON.stringify(result),
        },
      };

      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify(functionResult));

        // CRITICAL: Send response.create to continue the conversation after function execution
        const responseCreate = {
          type: "response.create",
          response: {
            modalities: ["text", "audio"],
            instructions: "Continue the conversation based on the function call result. Provide a helpful response to the user.",
          },
        };

        this.ws.send(JSON.stringify(responseCreate));
        this.logger.info("Response continuation sent after function execution");
      }

      // Update session activity
      if (result.success) {
        this.session.lastActivity = `Function ${name} executed successfully`;
      } else {
        this.session.lastActivity = `Function ${name} failed: ${result.error}`;
      }

    } catch (error) {
      this.logger.error("Function call execution failed", { error: (error as Error).message, name });

      // Send error result and continue conversation
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        const errorResult = {
          type: "conversation.item.create",
          item: {
            type: "function_call_output",
            call_id,
            output: JSON.stringify({ success: false, error: (error as Error).message }),
          },
        };

        this.ws.send(JSON.stringify(errorResult));

        const responseCreate = {
          type: "response.create",
          response: {
            modalities: ["text", "audio"],
            instructions: "The function call failed. Inform the user politely and ask how you can help.",
          },
        };

        this.ws.send(JSON.stringify(responseCreate));
      }
    }
  }

  private forwardAudioToTwilio(audioData: string): void {
    if (!this.twilioWs || this.twilioWs.readyState !== WebSocket.OPEN) {
      this.logger.warn("Cannot forward audio: Twilio WebSocket not available");
      return;
    }

    if (!this.twilioStreamSid) {
      this.logger.warn("Cannot forward audio: Twilio stream SID not set");
      return;
    }

    try {
      // Convert OpenAI PCM16 24kHz audio to Twilio PCMU 8kHz format
      // Twilio expects PCM16 mono 8kHz by default for media streams.
      // If OpenAI sends 24kHz, we need to convert it.
      const twilioAudioData = AudioConverter.openAIToTwilio(audioData);

      if (!twilioAudioData) {
        this.logger.warn("Audio conversion failed, skipping frame");
        return;
      }

      // Add audio buffer to queue for serialized processing
      const audioBuffer = Buffer.from(twilioAudioData, 'base64');

      // Split into 20ms frames and add to queue
      let frameIndex = 0;
      while (true) {
        const frame = AudioConverter.createTwilioFrame(audioBuffer, frameIndex);
        if (!frame) break;

        this.audioQueue.push(frame);
        frameIndex++;
      }

      this.logger.info("Audio added to queue", {
        originalLength: audioData.length,
        convertedLength: twilioAudioData.length,
        frames: frameIndex,
        queueSize: this.audioQueue.length,
        streamSid: this.twilioStreamSid
      });

      // Start processing queue if not already running
      this.startAudioQueueProcessor();
    } catch (error) {
      this.logger.error("Failed to forward audio to Twilio", {
        error: (error as Error).message
      });
    }
  }

  private startAudioQueueProcessor(): void {
    if (this.isProcessingQueue) {
      return; // Already processing
    }

    this.isProcessingQueue = true;
    this.processAudioQueue();
  }

  private processAudioQueue(): void {
    if (this.audioQueue.length === 0) {
      this.isProcessingQueue = false;
      this.logger.info("Audio queue processing completed");
      return;
    }

    if (!this.twilioWs || this.twilioWs.readyState !== WebSocket.OPEN) {
      this.logger.warn("Twilio WebSocket not available, clearing audio queue");
      this.audioQueue = [];
      this.isProcessingQueue = false;
      return;
    }

    if (!this.twilioStreamSid) {
      this.logger.warn("Twilio stream SID not available, clearing audio queue");
      this.audioQueue = [];
      this.isProcessingQueue = false;
      return;
    }

    // Send the next frame in the queue
    const frame = this.audioQueue.shift();
    if (frame) {
      const twilioMessage = {
        event: "media",
        streamSid: this.twilioStreamSid,
        media: {
          track: "outbound",
          payload: frame.toString('base64'), // Base64 encode the payload
        },
      };

      this.twilioWs.send(JSON.stringify(twilioMessage));
    }

    // Schedule next frame in 20ms for proper pacing
    setTimeout(() => this.processAudioQueue(), 20);
  }

  private stopAudioQueue(): void {
    this.audioQueue = [];
    this.isProcessingQueue = false;
    this.logger.info("Audio queue stopped and cleared");
  }

  sendAudioToOpenAI(audioData: Buffer): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    try {
      // Convert Twilio PCMU 8kHz audio to OpenAI PCM16 24kHz format
      const openaiAudioData = AudioConverter.twilioToOpenAI(audioData.toString('base64'));

      if (!openaiAudioData) {
        this.logger.warn("Audio conversion failed for OpenAI, skipping frame");
        return;
      }

      const audioMessage = {
        type: "input_audio_buffer.append",
        audio: openaiAudioData,
      };

      this.ws.send(JSON.stringify(audioMessage));
    } catch (error) {
      this.logger.error("Failed to send audio to OpenAI", {
        error: (error as Error).message
      });
    }
  }

  commitAudioBuffer(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    const commitMessage = {
      type: "input_audio_buffer.commit",
    };

    this.ws.send(JSON.stringify(commitMessage));
    this.logger.info("Audio buffer committed to OpenAI");
  }

  createResponse(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    const responseMessage = {
      type: "response.create",
      response: {
        modalities: ["text", "audio"],
        instructions: "Please respond to the user's input appropriately based on your role as a restaurant reservation concierge.",
      },
    };

    this.ws.send(JSON.stringify(responseMessage));
    this.logger.info("Response generation requested from OpenAI");
  }

  // Method to periodically send keepalive messages to Twilio
  startKeepaliveMessages(): void {
    if (this.keepaliveInterval) {
      clearInterval(this.keepaliveInterval); // Clear existing interval if any
    }

    this.keepaliveInterval = setInterval(() => {
      if (this.twilioWs && this.twilioWs.readyState === WebSocket.OPEN && this.twilioStreamSid) {
        const keepaliveMessage = {
          event: "mark",
          streamSid: this.twilioStreamSid,
          mark: {
            name: "keepalive",
          },
        };
        this.twilioWs.send(JSON.stringify(keepaliveMessage));
        this.logger.debug("Sent Twilio keepalive message");
      } else {
        this.logger.warn("Could not send Twilio keepalive: WebSocket not open or streamSid missing");
      }
    }, this.keepaliveIntervalMs);

    this.logger.info(`Started sending keepalive messages to Twilio every ${this.keepaliveIntervalMs}ms`);
  }

  // Method to stop sending keepalive messages
  stopKeepaliveMessages(): void {
    if (this.keepaliveInterval) {
      clearInterval(this.keepaliveInterval);
      this.keepaliveInterval = null;
      this.logger.info("Stopped sending keepalive messages to Twilio");
    }
  }


  private attemptReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.logger.error("Max reconnection attempts reached");
      return;
    }

    this.reconnectAttempts++;
    const delay = Math.pow(2, this.reconnectAttempts) * 1000; // Exponential backoff

    this.logger.info(`Attempting reconnection ${this.reconnectAttempts}/${this.maxReconnectAttempts} in ${delay}ms`);

    setTimeout(() => {
      this.connect().catch((error) => {
        this.logger.error("Reconnection failed", { error: error.message });
      });
    }, delay);
  }

  disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    // Stop keepalive messages
    this.stopKeepaliveMessages();

    // Stop and clear audio queue to prevent resource leaks
    this.stopAudioQueue();
  }
}