import OpenAI from "openai";
import WebSocket from "ws";
import { config } from "../config/environment.js";
import { Logger } from "./logger.js";
import { SessionData } from "./session-manager.js";
import { FunctionCalling } from "./function-calling.js";

const openai = new OpenAI({ apiKey: config.OPENAI_API_KEY });

export class OpenAIRealtimeClient {
  private ws: WebSocket | null = null;
  private logger: Logger;
  private session: SessionData;
  private functionCalling: FunctionCalling;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 3;

  constructor(session: SessionData) {
    this.session = session;
    this.logger = session.logger;
    this.functionCalling = new FunctionCalling(this.logger);
  }

  async connect(): Promise<void> {
    try {
      this.logger.info("Connecting to OpenAI Realtime API");

      // Note: The actual OpenAI Realtime API WebSocket URL would be different
      // This is a placeholder for the actual implementation
      const wsUrl = "wss://api.openai.com/v1/realtime";
      
      this.ws = new WebSocket(wsUrl, {
        headers: {
          "Authorization": `Bearer ${config.OPENAI_API_KEY}`,
          "OpenAI-Beta": "realtime=v1",
        },
      });

      this.ws.on("open", () => {
        this.logger.success("OpenAI Realtime API connection established");
        this.sendSessionConfig();
        this.reconnectAttempts = 0;
      });

      this.ws.on("message", (data) => {
        this.handleOpenAIMessage(data);
      });

      this.ws.on("error", (error) => {
        this.logger.error("OpenAI WebSocket error", { error: error.message });
      });

      this.ws.on("close", (code, reason) => {
        this.logger.warn("OpenAI WebSocket connection closed", { code, reason: reason.toString() });
        this.attemptReconnect();
      });

    } catch (error) {
      this.logger.error("Failed to connect to OpenAI Realtime API", { error: (error as Error).message });
      throw error;
    }
  }

  private sendSessionConfig(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    const sessionConfig = {
      type: "session.update",
      session: {
        modalities: ["text", "audio"],
        instructions: config.SYSTEM_PROMPT,
        voice: "alloy",
        input_audio_format: "pcm16",
        output_audio_format: "pcm16",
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
      },
    };

    this.ws.send(JSON.stringify(sessionConfig));
    this.logger.info("Session configuration sent to OpenAI");
  }

  private handleOpenAIMessage(data: WebSocket.Data): void {
    try {
      const message = JSON.parse(data.toString());

      switch (message.type) {
        case "session.created":
          this.logger.info("OpenAI session created", { sessionId: message.session.id });
          break;

        case "conversation.item.created":
          if (message.item.type === "message" && message.item.role === "assistant") {
            this.logger.info("AI response generated");
          }
          break;

        case "response.audio.delta":
          // Handle streaming audio from OpenAI
          this.forwardAudioToTwilio(message.delta);
          break;

        case "response.audio.done":
          this.logger.info("Audio response completed");
          break;

        case "conversation.item.input_audio_transcription.completed":
          const transcript = message.transcript;
          this.logger.info("User input transcribed", { transcript });
          this.session.lastActivity = `User said: ${transcript}`;
          break;

        case "response.function_call_arguments.delta":
          // Handle streaming function call arguments
          break;

        case "response.function_call_arguments.done":
          this.handleFunctionCall(message);
          break;

        case "error":
          this.logger.error("OpenAI API error", { error: message.error });
          break;

        default:
          this.logger.info("Received OpenAI message", { type: message.type });
      }

    } catch (error) {
      this.logger.error("Failed to parse OpenAI message", { error: (error as Error).message });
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
      }

      // Update session activity
      if (result.success) {
        this.session.lastActivity = `Function ${name} executed successfully`;
      } else {
        this.session.lastActivity = `Function ${name} failed: ${result.error}`;
      }

    } catch (error) {
      this.logger.error("Function call execution failed", { error: (error as Error).message, name });
    }
  }

  private forwardAudioToTwilio(audioData: string): void {
    // In a real implementation, this would forward the audio data to Twilio
    // via the WebSocket connection to the Twilio Media Stream
    // For now, we'll just log that we received audio
    this.logger.info("Forwarding audio to Twilio", { dataLength: audioData.length });
  }

  sendAudioToOpenAI(audioData: Buffer): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    const audioMessage = {
      type: "input_audio_buffer.append",
      audio: audioData.toString("base64"),
    };

    this.ws.send(JSON.stringify(audioMessage));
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
  }
}
