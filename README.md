# AI Voice Concierge

Real-time AI voice assistant for Twilio phone calls using OpenAI's Realtime API.

## Setup

1. Install dependencies:
```bash
npm install
```

2. Set environment variables in `.env`:
```
OPENAI_API_KEY=sk-your-key-here
TWILIO_ACCOUNT_SID=your-sid
TWILIO_AUTH_TOKEN=your-token
TWILIO_WEBHOOK_URL=https://your-app.replit.app
SYSTEM_PROMPT=You are a helpful AI assistant...
```

3. Build and start:
```bash
npm run build
npm start
```

## Twilio Configuration

Set webhook URL in your Twilio phone number configuration:
- **Voice URL**: `https://your-app.replit.app/api/webhooks/twilio/voice`
- **HTTP Method**: POST

## Usage

1. Call your Twilio phone number
2. Speak naturally - the AI will respond via voice
3. Monitor logs in the console for debugging

## API Endpoints

- `GET /api/health` - Health check
- `POST /api/webhooks/twilio/voice` - Incoming call handler
- `POST /api/webhooks/twilio/status` - Call status updates
- `WS /ws/media/:sessionId` - WebSocket for audio streaming

## Architecture

Phone Call → Twilio → WebSocket → OpenAI Realtime API → Audio Response → Twilio