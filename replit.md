# Overview

This is a real-time AI voice concierge system that bridges Twilio PSTN/SIP phone calls to OpenAI's Realtime API for natural speech-to-speech interactions. The application provides a complete solution for automating inbound phone workflows like reservations, customer queries, and concierge services. It features a modern React dashboard for monitoring active calls, system metrics, and configuration management, backed by a Node.js server that handles telephony integration and AI processing.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend Architecture
- **Framework**: React with TypeScript using Vite as the build tool
- **UI Components**: Radix UI primitives with shadcn/ui component library
- **Styling**: Tailwind CSS with CSS variables for theming (dark mode ready)
- **State Management**: TanStack Query for server state, React hooks for local state
- **Routing**: Wouter for lightweight client-side routing
- **Real-time Updates**: WebSocket connection for live dashboard updates

## Backend Architecture
- **Runtime**: Node.js 20+ with Express server framework
- **WebSocket Integration**: Dual WebSocket servers - one for console communication (`/ws`) and one for Twilio media streams (`/ws/media`)
- **Session Management**: In-memory storage with ephemeral session handling and correlation IDs for request tracing
- **Function Calling**: Async function calling system for external API integration (e.g., reservation bookings)
- **Logging**: Structured JSON logging with Pino, including correlation IDs for request tracing
- **Configuration**: Environment-based config management with validation

## Data Storage Solutions
- **Database**: Drizzle ORM configured for PostgreSQL with NeonDB serverless driver
- **Schema Design**: Modular schema including users, call sessions, system metrics, logs, and configuration tables
- **Caching**: In-memory storage implementation with optional Redis support for session state and rate limiting
- **Migration Support**: Drizzle Kit for database schema migrations

## Authentication and Authorization
- **Session-based**: Uses `connect-pg-simple` for PostgreSQL session storage
- **User Management**: Basic user schema with username/password authentication
- **Access Control**: Environment variable validation ensures required credentials are present

## Real-time Communication
- **Telephony Integration**: Twilio WebSocket media streams for bidirectional audio
- **AI Processing**: Direct streaming integration with OpenAI Realtime API (gpt-5 model)
- **Multi-language Support**: Dynamic language handling for input/output
- **Voice Activity Detection**: Server-side VAD through OpenAI Realtime API

## Business Logic
- **System Prompts**: Configurable AI persona and business logic
- **Reservation System**: Built-in async function for handling booking workflows
- **Multi-language**: Support for dynamic language switching during calls
- **Business Configuration**: Environment-based business hours, location, and contact information

# External Dependencies

## Core Services
- **Twilio**: PSTN/SIP telephony integration for inbound call handling and media streaming
- **OpenAI Realtime API**: Speech-to-speech AI processing with the gpt-5 model
- **NeonDB**: PostgreSQL serverless database for persistent data storage

## Development Tools
- **Drizzle**: Type-safe ORM and query builder for PostgreSQL
- **Vite**: Fast build tool and development server with HMR
- **Replit Plugins**: Development banner and cartographer for Replit environment integration

## Optional Integrations
- **Redis**: Configurable caching layer for session state and rate limiting
- **OpenTelemetry**: Optional observability and metrics collection

## Frontend Libraries
- **TanStack Query**: Server state management and caching
- **Radix UI**: Accessible component primitives
- **Tailwind CSS**: Utility-first CSS framework
- **FontAwesome**: Icon library for dashboard UI

## Backend Libraries
- **Pino**: High-performance structured logging
- **WebSocket (ws)**: WebSocket server implementation
- **Dotenv**: Environment variable management
- **Express**: Web application framework