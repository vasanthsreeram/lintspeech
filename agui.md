TITLE: Implementing AG-UI Chat Endpoint with OpenAI Streaming in TypeScript
DESCRIPTION: This TypeScript code sets up an Express.js server that exposes a `/awp` endpoint. It processes incoming AG-UI `RunAgentInput` requests, converts AG-UI messages to OpenAI's format, streams responses from the OpenAI `gpt-3.5-turbo` model, and encodes these responses as various AG-UI events (e.g., `RUN_STARTED`, `TEXT_MESSAGE_CONTENT`, `RUN_FINISHED`) using Server-Sent Events (SSE). The endpoint ensures real-time streaming of AI-generated content back to the client.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/server.mdx#_snippet_18

LANGUAGE: typescript
CODE:
```
import express, { Request, Response } from "express"
import {
  RunAgentInputSchema,
  RunAgentInput,
  EventType,
  Message,
} from "@ag-ui/core"
import { EventEncoder } from "@ag-ui/encoder"
import { OpenAI } from "openai"
import { v4 as uuidv4 } from "uuid"

const app = express()

app.use(express.json())

app.post("/awp", async (req: Request, res: Response) => {
  try {
    // Parse and validate the request body
    const input: RunAgentInput = RunAgentInputSchema.parse(req.body)

    // Set up SSE headers
    res.setHeader("Content-Type", "text/event-stream")
    res.setHeader("Cache-Control", "no-cache")
    res.setHeader("Connection", "keep-alive")

    // Create an event encoder
    const encoder = new EventEncoder()

    // Send run started event
    const runStarted = {
      type: EventType.RUN_STARTED,
      threadId: input.threadId,
      runId: input.runId,
    }
    res.write(encoder.encode(runStarted))

    // Initialize OpenAI client
    const client = new OpenAI()

    // Convert AG-UI messages to OpenAI messages format
    const openaiMessages = input.messages
      .filter((msg: Message) =>
        ["user", "system", "assistant"].includes(msg.role)
      )
      .map((msg: Message) => ({
        role: msg.role as "user" | "system" | "assistant",
        content: msg.content || "",
      }))

    // Generate a message ID for the assistant's response
    const messageId = uuidv4()

    // Send text message start event
    const textMessageStart = {
      type: EventType.TEXT_MESSAGE_START,
      messageId,
      role: "assistant",
    }
    res.write(encoder.encode(textMessageStart))

    // Create a streaming completion request
    const stream = await client.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: openaiMessages,
      stream: true,
    })

    // Process the streaming response and send content events
    for await (const chunk of stream) {
      if (chunk.choices[0]?.delta?.content) {
        const content = chunk.choices[0].delta.content
        const textMessageContent = {
          type: EventType.TEXT_MESSAGE_CONTENT,
          messageId,
          delta: content,
        }
        res.write(encoder.encode(textMessageContent))
      }
    }

    // Send text message end event
    const textMessageEnd = {
      type: EventType.TEXT_MESSAGE_END,
      messageId,
    }
    res.write(encoder.encode(textMessageEnd))

    // Send run finished event
    const runFinished = {
      type: EventType.RUN_FINISHED,
      threadId: input.threadId,
      runId: input.runId,
    }
    res.write(encoder.encode(runFinished))

    // End the response
    res.end()
  } catch (error) {
    res.status(422).json({ error: (error as Error).message })
  }
})

app.listen(8000, () => {
  console.log("Server running on http://localhost:8000")
})
```

----------------------------------------

TITLE: Defining Text Message Content Event in AG-UI (TypeScript)
DESCRIPTION: Defines the structure for the `TEXT_MESSAGE_CONTENT` event, used to stream chunks of text content for a message. It includes the event `type`, the `messageId` of the message being streamed, and the `delta` string containing the text chunk to append.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/messages.mdx#_snippet_9

LANGUAGE: typescript
CODE:
```
interface TextMessageContentEvent {
  type: EventType.TEXT_MESSAGE_CONTENT
  messageId: string
  delta: string // Text chunk to append
}
```

----------------------------------------

TITLE: Implementing Streaming OpenAI Agent with AG-UI in TypeScript
DESCRIPTION: This TypeScript class, `OpenAIAgent`, extends `AbstractAgent` from `@ag-ui/client` to integrate with OpenAI's streaming chat completions API. It initializes the OpenAI client, transforms AG-UI input messages and tools into OpenAI's format, and streams back responses as `TEXT_MESSAGE_CHUNK` or `TOOL_CALL_CHUNK` events. It also includes error handling and emits `RUN_STARTED` and `RUN_FINISHED` events.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/middleware.mdx#_snippet_13

LANGUAGE: typescript
CODE:
```
// integrations/openai/src/index.ts
import {
  AbstractAgent,
  RunAgentInput,
  EventType,
  BaseEvent,
} from "@ag-ui/client"
import { Observable } from "rxjs"

import { OpenAI } from "openai"

export class OpenAIAgent extends AbstractAgent {
  private openai: OpenAI

  constructor(openai?: OpenAI) {
    super()
    // Initialize OpenAI client - uses OPENAI_API_KEY from environment if not provided
    this.openai = openai ?? new OpenAI()
  }

  protected run(input: RunAgentInput): Observable<BaseEvent> {
    return new Observable<BaseEvent>((observer) => {
      // Same as before - emit RUN_STARTED to begin
      observer.next({
        type: EventType.RUN_STARTED,
        threadId: input.threadId,
        runId: input.runId,
      } as any)

      // NEW: Instead of hardcoded response, call OpenAI's API
      this.openai.chat.completions
        .create({
          model: "gpt-4o",
          stream: true, // Enable streaming for real-time responses
          // Convert AG-UI tools format to OpenAI's expected format
          tools: input.tools.map((tool) => ({
            type: "function",
            function: {
              name: tool.name,
              description: tool.description,
              parameters: tool.parameters,
            },
          })),
          // Transform AG-UI messages to OpenAI's message format
          messages: input.messages.map((message) => ({
            role: message.role as any,
            content: message.content ?? "",
            // Include tool calls if this is an assistant message with tools
            ...(message.role === "assistant" && message.toolCalls
              ? {
                  tool_calls: message.toolCalls,
                }
              : {}),
            // Include tool call ID if this is a tool result message
            ...(message.role === "tool"
              ? { tool_call_id: message.toolCallId }
              : {}),
          })),
        })
        .then(async (response) => {
          const messageId = Date.now().toString()

          // NEW: Stream each chunk from OpenAI's response
          for await (const chunk of response) {
            // Handle text content chunks
            if (chunk.choices[0].delta.content) {
              observer.next({
                type: EventType.TEXT_MESSAGE_CHUNK, // Chunk events open and close messages automatically
                messageId,
                delta: chunk.choices[0].delta.content,
              } as any)
            }
            // Handle tool call chunks (when the model wants to use a function)
            else if (chunk.choices[0].delta.tool_calls) {
              let toolCall = chunk.choices[0].delta.tool_calls[0]

              observer.next({
                type: EventType.TOOL_CALL_CHUNK,
                toolCallId: toolCall.id,
                toolCallName: toolCall.function?.name,
                parentMessageId: messageId,
                delta: toolCall.function?.arguments,
              } as any)
            }
          }

          // Same as before - emit RUN_FINISHED when complete
          observer.next({
            type: EventType.RUN_FINISHED,
            threadId: input.threadId,
            runId: input.runId,
          } as any)

          observer.complete()
        })
        // NEW: Handle errors from the API
        .catch((error) => {
          observer.next({
            type: EventType.RUN_ERROR,
            message: error.message,
          } as any)

          observer.error(error)
        })
    })
  }
}
```

----------------------------------------

TITLE: Installing @ag-ui/core package (Bash)
DESCRIPTION: This command installs the core Agent User Interaction Protocol SDK package using npm, the Node.js package manager. It is the first step to include the SDK in your project.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/js/core/overview.mdx#_snippet_0

LANGUAGE: bash
CODE:
```
npm install @ag-ui/core
```

----------------------------------------

TITLE: Implementing Streaming Chat Endpoint with FastAPI and OpenAI
DESCRIPTION: This Python snippet defines a FastAPI endpoint that integrates with OpenAI's API to stream chat completions. It uses AG-UI's `EventEncoder` to format responses as Server-Sent Events (SSE), including `RunStartedEvent`, `TextMessageStartEvent`, `TextMessageContentEvent`, `TextMessageEndEvent`, and `RunFinishedEvent` for real-time updates.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/server.mdx#_snippet_8

LANGUAGE: python
CODE:
```
from fastapi import FastAPI, Request
from fastapi.responses import StreamingResponse
from ag_ui.core import (
  RunAgentInput,
  Message,
  EventType,
  RunStartedEvent,
  RunFinishedEvent,
  TextMessageStartEvent,
  TextMessageContentEvent,
  TextMessageEndEvent
)
from ag_ui.encoder import EventEncoder
import uuid
from openai import OpenAI

app = FastAPI(title="AG-UI Endpoint")

@app.post("/awp")
async def my_endpoint(input_data: RunAgentInput):
    async def event_generator():
        # Create an event encoder to properly format SSE events
        encoder = EventEncoder()

        # Send run started event
        yield encoder.encode(
          RunStartedEvent(
            type=EventType.RUN_STARTED,
            thread_id=input_data.thread_id,
            run_id=input_data.run_id
          )
        )

        # Initialize OpenAI client
        client = OpenAI()

        # Generate a message ID for the assistant's response
        message_id = uuid.uuid4()

        # Send text message start event
        yield encoder.encode(
            TextMessageStartEvent(
                type=EventType.TEXT_MESSAGE_START,
                message_id=message_id,
                role="assistant"
            )
        )

        # Create a streaming completion request
        stream = client.chat.completions.create(
            model="gpt-3.5-turbo",
            messages=openai_messages,
            stream=True
        )

        # Process the streaming response and send content events
        for chunk in stream:
            if hasattr(chunk.choices[0].delta, "content") and chunk.choices[0].delta.content:
                content = chunk.choices[0].delta.content
                yield encoder.encode(
                    TextMessageContentEvent(
                        type=EventType.TEXT_MESSAGE_CONTENT,
                        message_id=message_id,
                        delta=content
                    )
                )

        # Send text message end event
        yield encoder.encode(
            TextMessageEndEvent(
                type=EventType.TEXT_MESSAGE_END,
                message_id=message_id
            )
        )

        # Send run finished event
        yield encoder.encode(
          RunFinishedEvent(
            type=EventType.RUN_FINISHED,
            thread_id=input_data.thread_id,
            run_id=input_data.run_id
          )
        )

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream"
    )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
```

----------------------------------------

TITLE: State Management Event Flow - Mermaid
DESCRIPTION: This sequence diagram depicts the snapshot-delta pattern for state management, showing initial `StateSnapshot` transfers, subsequent `StateDelta` incremental updates, and occasional full `StateSnapshot` refreshes, including `MessagesSnapshot` for conversation history. This optimizes for both completeness and efficiency.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/events.mdx#_snippet_3

LANGUAGE: Mermaid
CODE:
```
sequenceDiagram
    participant Agent
    participant Client

    Note over Agent,Client: Initial state transfer
    Agent->>Client: StateSnapshot

    Note over Agent,Client: Incremental updates
    loop State changes over time
        Agent->>Client: StateDelta
        Agent->>Client: StateDelta
    end

    Note over Agent,Client: Occasional full refresh
    Agent->>Client: StateSnapshot

    loop More incremental updates
        Agent->>Client: StateDelta
    end

    Note over Agent,Client: Message history update
    Agent->>Client: MessagesSnapshot
```

----------------------------------------

TITLE: Converting AG-UI Messages to OpenAI Format (TypeScript)
DESCRIPTION: Demonstrates how to transform an array of AG-UI messages into a format compatible with the OpenAI API. It filters for relevant roles ("user", "system", "assistant"), maps fields, and includes tool calls if present in assistant messages, ensuring vendor neutrality.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/messages.mdx#_snippet_6

LANGUAGE: typescript
CODE:
```
// Example: Converting AG-UI messages to OpenAI format
const openaiMessages = agUiMessages
  .filter((msg) => ["user", "system", "assistant"].includes(msg.role))
  .map((msg) => ({
    role: msg.role as "user" | "system" | "assistant",
    content: msg.content || "",
    // Map tool calls if present
    ...(msg.role === "assistant" && msg.toolCalls
      ? {
          tool_calls: msg.toolCalls.map((tc) => ({
            id: tc.id,
            type: tc.type,
            function: {
              name: tc.function.name,
              arguments: tc.function.arguments,
            },
          })),
        }
      : {}),
  }))
```

----------------------------------------

TITLE: Implementing a Simple Agent with Event Streaming in TypeScript
DESCRIPTION: Shows a basic implementation of a custom agent extending `AbstractAgent` that uses an RxJS Observable to emit a sequence of AG-UI events, including run start, text message streaming, and run finish.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/agents.mdx#_snippet_3

LANGUAGE: typescript
CODE:
```
import {
  AbstractAgent,
  RunAgent,
  RunAgentInput,
  EventType,
  BaseEvent,
} from "@ag-ui/client"
import { Observable } from "rxjs"

class SimpleAgent extends AbstractAgent {
  protected run(input: RunAgentInput): RunAgent {
    const { threadId, runId } = input

    return () =>
      new Observable<BaseEvent>((observer) => {
        // Emit RUN_STARTED event
        observer.next({
          type: EventType.RUN_STARTED,
          threadId,
          runId,
        })

        // Send a message
        const messageId = Date.now().toString()

        // Message start
        observer.next({
          type: EventType.TEXT_MESSAGE_START,
          messageId,
          role: "assistant",
        })

        // Message content
        observer.next({
          type: EventType.TEXT_MESSAGE_CONTENT,
          messageId,
          delta: "Hello, world!",
        })

        // Message end
        observer.next({
          type: EventType.TEXT_MESSAGE_END,
          messageId,
        })

        // Emit RUN_FINISHED event
        observer.next({
          type: EventType.RUN_FINISHED,
          threadId,
          runId,
        })

        // Complete the observable
        observer.complete()
      })
  }
}
```

----------------------------------------

TITLE: Setting OpenAI API Key - Bash
DESCRIPTION: This command sets your OpenAI API key as an environment variable. This key is essential for authenticating requests to the OpenAI API and should be replaced with your actual key.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/middleware.mdx#_snippet_0

LANGUAGE: bash
CODE:
```
export OPENAI_API_KEY=your-api-key-here
```

----------------------------------------

TITLE: Complete Conversation Example with Tool Usage in TypeScript
DESCRIPTION: Presents a full conversation history array demonstrating the flow of messages involving tool calls: a user query, an assistant response with a tool call, a tool result message, and the assistant's final response based on the result.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/messages.mdx#_snippet_17

LANGUAGE: typescript
CODE:
```
// Conversation history
;[
  // User query
  {
    id: "msg_1",
    role: "user",
    content: "What's the weather in New York?",
  },

  // Assistant response with tool call
  {
    id: "msg_2",
    role: "assistant",
    content: "Let me check the weather for you.",
    toolCalls: [
      {
        id: "call_1",
        type: "function",
        function: {
          name: "get_weather",
          arguments: '{"location": "New York", "unit": "celsius"}',
        },
      },
    ],
  },

  // Tool result
  {
    id: "result_1",
    role: "tool",
    content:
      '{"temperature": 22, "condition": "Partly Cloudy", "humidity": 65}',
    toolCallId: "call_1",
  },

  // Assistant's final response using tool results
  {
    id: "msg_3",
    role: "assistant",
    content:
      "The weather in New York is partly cloudy with a temperature of 22°C and 65% humidity.",
  },
]
```

----------------------------------------

TITLE: Defining Discriminated Event Union in Python
DESCRIPTION: This Python snippet shows how the main Event type is defined as a Pydantic Annotated union of various specific event classes. It uses Field(discriminator="type") to enable runtime validation and type checking based on the 'type' attribute present in all event objects.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/python/core/events.mdx#_snippet_18

LANGUAGE: python
CODE:
```
Event = Annotated[
    Union[
        TextMessageStartEvent,
        TextMessageContentEvent,
        TextMessageEndEvent,
        ToolCallStartEvent,
        ToolCallArgsEvent,
        ToolCallEndEvent,
        StateSnapshotEvent,
        StateDeltaEvent,
        MessagesSnapshotEvent,
        RawEvent,
        CustomEvent,
        RunStartedEvent,
        RunFinishedEvent,
        RunErrorEvent,
        StepStartedEvent,
        StepFinishedEvent,
    ],
    Field(discriminator="type")
]
```

----------------------------------------

TITLE: Extending AbstractAgent in TypeScript
DESCRIPTION: Shows the basic structure for creating a custom agent by extending the `AbstractAgent` class and implementing the required `run` method.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/agents.mdx#_snippet_0

LANGUAGE: typescript
CODE:
```
import { AbstractAgent } from "@ag-ui/client"

class MyAgent extends AbstractAgent {
  protected run(input: RunAgentInput): RunAgent {
    // Implementation details
  }
}
```

----------------------------------------

TITLE: Streaming AG-UI Events with Server-Sent Events (TypeScript)
DESCRIPTION: This snippet extends the Express endpoint to support Server-Sent Events (SSE) for streaming AG-UI events. After parsing and validating the input, it sets the necessary SSE headers. It then uses `EventEncoder` from `@ag-ui/encoder` to encode `RUN_STARTED` and `RUN_FINISHED` events, writing them to the response stream before ending the connection.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/server.mdx#_snippet_17

LANGUAGE: TypeScript
CODE:
```
import express, { Request, Response } from "express"
import { RunAgentInputSchema, RunAgentInput, EventType } from "@ag-ui/core"
import { EventEncoder } from "@ag-ui/encoder"

const app = express()

app.use(express.json())

app.post("/awp", async (req: Request, res: Response) => {
  try {
    // Parse and validate the request body
    const input: RunAgentInput = RunAgentInputSchema.parse(req.body)

    // Set up SSE headers
    res.setHeader("Content-Type", "text/event-stream")
    res.setHeader("Cache-Control", "no-cache")
    res.setHeader("Connection", "keep-alive")

    // Create an event encoder
    const encoder = new EventEncoder()

    // Send run started event
    const runStarted = {
      type: EventType.RUN_STARTED,
      threadId: input.threadId,
      runId: input.runId,
    }
    res.write(encoder.encode(runStarted))

    // Send run finished event
    const runFinished = {
      type: EventType.RUN_FINISHED,
      threadId: input.threadId,
      runId: input.runId,
    }
    res.write(encoder.encode(runFinished))

    // End the response
    res.end()
  } catch (error) {
    res.status(422).json({ error: (error as Error).message })
  }
})

app.listen(8000, () => {
  console.log("Server running on http://localhost:8000")
})
```

----------------------------------------

TITLE: Defining Content Generation Tool Schema (TypeScript)
DESCRIPTION: Provides the schema definition for a generateImage tool. It specifies the tool's name, description, and parameters, including a required prompt string and optional style string and dimensions object. This schema enables the agent to request image generation.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/tools.mdx#_snippet_10

LANGUAGE: TypeScript
CODE:
```
{
  name: "generateImage",
  description: "Generate an image based on a description",
  parameters: {
    type: "object",
    properties: {
      prompt: {
        type: "string",
        description: "Description of the image to generate"
      },
      style: {
        type: "string",
        description: "Visual style for the image"
      },
      dimensions: {
        type: "object",
        properties: {
          width: { type: "number" },
          height: { type: "number" }
        },
        description: "Dimensions of the image"
      }
    },
    required: ["prompt"]
  }
}
```

----------------------------------------

TITLE: Running an Agent with HttpAgent Client
DESCRIPTION: Shows how to create an instance of the `HttpAgent` client, configure it with a URL and IDs, execute the `runAgent` method with parameters, and subscribe to the resulting observable to handle incoming events.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/architecture.mdx#_snippet_2

LANGUAGE: typescript
CODE:
```
// Create an HTTP agent client
const agent = new HttpAgent({
  url: "https://your-agent-endpoint.com/agent",
  agentId: "unique-agent-id",
  threadId: "conversation-thread"
});

// Start the agent and handle events
agent.runAgent({
  tools: [...],
  context: [...]
}).subscribe({
  next: (event) => {
    // Handle different event types
    switch(event.type) {
      case EventType.TEXT_MESSAGE_CONTENT:
        // Update UI with new content
        break;
      // Handle other event types
    }
  },
  error: (error) => console.error("Agent error:", error),
  complete: () => console.log("Agent run complete")
});
```

----------------------------------------

TITLE: Implementing Server-Sent Events (SSE) for AG-UI (Python)
DESCRIPTION: This Python code enhances the FastAPI endpoint to support Server-Sent Events (SSE) for streaming AG-UI events. It uses `StreamingResponse` and an `EventEncoder` to send `RunStartedEvent` and `RunFinishedEvent` back to the client, demonstrating real-time communication within the AG-UI protocol.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/server.mdx#_snippet_7

LANGUAGE: python
CODE:
```
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import StreamingResponse
from ag_ui.core import RunAgentInput, Message, EventType, RunStartedEvent, RunFinishedEvent
from ag_ui.encoder import EventEncoder

app = FastAPI(title="AG-UI Endpoint")

@app.post("/awp")
async def my_endpoint(input_data: RunAgentInput):
    async def event_generator():
        # Create an event encoder to properly format SSE events
        encoder = EventEncoder()

        # Send run started event
        yield encoder.encode(
          RunStartedEvent(
            type=EventType.RUN_STARTED,
            thread_id=input_data.thread_id,
            run_id=input_data.run_id
          )
        )

        # Send run finished event
        yield encoder.encode(
          RunFinishedEvent(
            type=EventType.RUN_FINISHED,
            thread_id=input_data.thread_id,
            run_id=input_data.run_id
          )
        )

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream"
    )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
```

----------------------------------------

TITLE: Defining RunAgentInput Class (Python)
DESCRIPTION: Defines the `RunAgentInput` class, a Pydantic model used to structure the input parameters for running an agent in the Agent UI Protocol Python SDK. It includes fields for thread ID, run ID, agent state, message history, available tools, context objects, and forwarded properties. This structure is typically used as the body for HTTP POST requests to initiate an agent run.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/python/core/types.mdx#_snippet_0

LANGUAGE: Python
CODE:
```
class RunAgentInput(ConfiguredBaseModel):
    thread_id: str
    run_id: str
    state: Any
    messages: List[Message]
    tools: List[Tool]
    context: List[Context]
    forwarded_props: Any
```

----------------------------------------

TITLE: Defining a Custom AG-UI Agent
DESCRIPTION: Illustrates the core `RunAgent` interface and provides an example implementation of a simple agent that returns a predefined sequence of lifecycle and message events.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/architecture.mdx#_snippet_1

LANGUAGE: typescript
CODE:
```
// Core agent execution interface
type RunAgent = () => Observable<BaseEvent>

class MyAgent extends AbstractAgent {
  run(input: RunAgentInput): RunAgent {
    const { threadId, runId } = input
    return () =>
      from([
        { type: EventType.RUN_STARTED, threadId, runId },
        {
          type: EventType.MESSAGES_SNAPSHOT,
          messages: [
            { id: "msg_1", role: "assistant", content: "Hello, world!" }
          ],
        },
        { type: EventType.RUN_FINISHED, threadId, runId },
      ])
  }
}
```

----------------------------------------

TITLE: Backend Agent Emitting State Updates (Python)
DESCRIPTION: Shows a Python LangGraph agent function updating its internal state and emitting the changes to the frontend using a `copilotkit_emit_state` function, facilitating bidirectional synchronization.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/state.mdx#_snippet_10

LANGUAGE: Python
CODE:
```
# In the LangGraph agent
async def tool_node(self, state: ResearchState, config: RunnableConfig):
    # Update state with new information
    tool_state = {
        "title": new_state.get("title", ""),
        "outline": new_state.get("outline", {}),
        "sections": new_state.get("sections", []),
        # Other state properties...
    }

    # Emit updated state to frontend
    await copilotkit_emit_state(config, tool_state)

    return tool_state
```

----------------------------------------

TITLE: Running an HttpAgent and Handling Events - TypeScript
DESCRIPTION: This snippet demonstrates how to create an instance of HttpAgent, optionally set initial messages, run the agent with specific parameters (runId, tools, context), and subscribe to the agent's event stream to handle different event types, such as text message content.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/agents.mdx#_snippet_7

LANGUAGE: typescript
CODE:
```
// Create an agent instance
const agent = new HttpAgent({
  url: "https://your-agent-endpoint.com/agent",
})

// Add initial messages if needed
agent.messages = [
  {
    id: "1",
    role: "user",
    content: "Hello, how can you help me today?",
  },
]

// Run the agent
agent
  .runAgent({
    runId: "run_123",
    tools: [], // Optional tools
    context: [], // Optional context
  })
  .subscribe({
    next: (event) => {
      // Handle different event types
      switch (event.type) {
        case EventType.TEXT_MESSAGE_CONTENT:
          console.log("Content:", event.delta)
          break
        // Handle other events
      }
    },
    error: (error) => console.error("Error:", error),
    complete: () => console.log("Run complete"),
  })
```

----------------------------------------

TITLE: Creating a Custom Agent Class in TypeScript
DESCRIPTION: Provides a template for defining a custom agent class by extending `AbstractAgent`, indicating where custom properties, methods, and the `run` method implementation would go.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/agents.mdx#_snippet_2

LANGUAGE: typescript
CODE:
```
class CustomAgent extends AbstractAgent {
  // Custom properties and methods

  protected run(input: RunAgentInput): RunAgent {
    // Implement the agent's logic
  }
}
```

----------------------------------------

TITLE: Illustrating Lifecycle Events Flow - Mermaid
DESCRIPTION: This Mermaid sequence diagram illustrates the typical flow of lifecycle events in an Agent User Interaction Protocol run. It shows the mandatory RunStarted event, optional StepStarted and StepFinished pairs, and the concluding RunFinished or RunError event, demonstrating how agents and clients communicate run progression.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/events.mdx#_snippet_0

LANGUAGE: mermaid
CODE:
```
sequenceDiagram
    participant Agent
    participant Client

    Note over Agent,Client: Run begins
    Agent->>Client: RunStarted

    opt Sending steps is optional
        Note over Agent,Client: Step execution
        Agent->>Client: StepStarted
        Agent->>Client: StepFinished
    end

    Note over Agent,Client: Run completes
    alt
        Agent->>Client: RunFinished
    else
        Agent->>Client: RunError
    end
```

----------------------------------------

TITLE: Tool Call Event Flow - Mermaid
DESCRIPTION: This sequence diagram illustrates the lifecycle of a tool call, showing the streaming pattern from `ToolCallStart` to `ToolCallArgs` (for arguments streaming) and concluding with `ToolCallEnd`. This allows frontends to display tool execution in real-time.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/events.mdx#_snippet_2

LANGUAGE: Mermaid
CODE:
```
sequenceDiagram
    participant Agent
    participant Client

    Note over Agent,Client: Tool call begins
    Agent->>Client: ToolCallStart

    loop Arguments streaming
        Agent->>Client: ToolCallArgs
    end

    Note over Agent,Client: Tool call completes
    Agent->>Client: ToolCallEnd
```

----------------------------------------

TITLE: Integrating AG-UI Tools with CopilotKit (TSX)
DESCRIPTION: Demonstrates how to use the useCopilotAction hook from CopilotKit to define and handle an AG-UI tool (confirmAction) within a React component. It shows the basic structure for defining the tool's name, description, parameters, and handler function.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/tools.mdx#_snippet_6

LANGUAGE: TSX
CODE:
```
import { useCopilotAction } from "@copilotkit/react-core"

// Define a tool for user confirmation
useCopilotAction({
  name: "confirmAction",
  description: "Ask the user to confirm an action",
  parameters: {
    type: "object",
    properties: {
      action: {
        type: "string",
        description: "The action to confirm",
      },
    },
    required: ["action"],
  },
  handler: async ({ action }) => {
    // Show a confirmation dialog
    const confirmed = await showConfirmDialog(action)
    return confirmed ? "approved" : "rejected"
  },
})
```

----------------------------------------

TITLE: Creating a Basic FastAPI AG-UI Endpoint (Python)
DESCRIPTION: This Python code defines a basic FastAPI application with a `/awp` POST endpoint that returns a 'Hello World' message. It sets up the server to run on `0.0.0.0:8000` using Uvicorn, serving as an initial AG-UI compatible endpoint.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/server.mdx#_snippet_2

LANGUAGE: python
CODE:
```
from fastapi import FastAPI, Request
import json
from ag_ui.core.types import RunAgentInput

app = FastAPI(title="AG-UI Endpoint")

@app.post("/awp")
async def my_endpoint():
    return { "message": "Hello World" }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
```

----------------------------------------

TITLE: Defining RunAgentInput Type (TypeScript)
DESCRIPTION: Defines the structure for input parameters when running an agent. This type is used as the body for the HTTP POST request in the API. It includes properties like thread ID, run ID, state, messages, tools, context, and forwarded properties.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/js/core/types.mdx#_snippet_0

LANGUAGE: typescript
CODE:
```
type RunAgentInput = {
  threadId: string
  runId: string
  state: any
  messages: Message[]
  tools: Tool[]
  context: Context[]
  forwardedProps: any
}
```

----------------------------------------

TITLE: Example Assistant Message with ToolCall in TypeScript
DESCRIPTION: Provides a concrete example of an assistant message object containing a 'toolCalls' array, demonstrating how a tool call is represented with its ID, type, and function details.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/messages.mdx#_snippet_12

LANGUAGE: typescript
CODE:
```
{
  id: "msg_123",
  role: "assistant",
  content: "I'll help you with that calculation.",
  toolCalls: [
    {
      id: "call_456",
      type: "function",
      function: {
        name: "calculate",
        arguments: '{"expression": "24 * 7"}'
      }
    }
  ]
}
```

----------------------------------------

TITLE: Stub AG-UI Agent Implementation - TypeScript
DESCRIPTION: This TypeScript code provides the initial stub implementation of the `OpenAIAgent` class, demonstrating how it extends `AbstractAgent` and emits a sequence of AG-UI events. It uses an RxJS `Observable` to simulate a chat interaction by sending a 'Hello world!' message.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/middleware.mdx#_snippet_11

LANGUAGE: typescript
CODE:
```
// integrations/openai/src/index.ts
import {
  AbstractAgent,
  BaseEvent,
  EventType,
  RunAgentInput
} from "@ag-ui/client"
import { Observable } from "rxjs"

export class OpenAIAgent extends AbstractAgent {
  protected run(input: RunAgentInput): Observable<BaseEvent> {
    const messageId = Date.now().toString()
    return new Observable<BaseEvent>((observer) => {
      observer.next({
        type: EventType.RUN_STARTED,
        threadId: input.threadId,
        runId: input.runId
      } as any)

      observer.next({
        type: EventType.TEXT_MESSAGE_START,
        messageId
      } as any)

      observer.next({
        type: EventType.TEXT_MESSAGE_CONTENT,
        messageId,
        delta: "Hello world!"
      } as any)

      observer.next({
        type: EventType.TEXT_MESSAGE_END,
        messageId
      } as any)

      observer.next({
        type: EventType.RUN_FINISHED,
        threadId: input.threadId,
        runId: input.runId
      } as any)

      observer.complete()
    })
  }
}
```

----------------------------------------

TITLE: Defining Tool Class (Python)
DESCRIPTION: Defines the `Tool` class, a Pydantic model representing a tool that an agent can call. It includes the tool's `name`, a `description` of its functionality, and `parameters` defined by a JSON Schema. Requires importing `Tool` from `ag_ui.core`.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/python/core/types.mdx#_snippet_11

LANGUAGE: python
CODE:
```
class Tool(ConfiguredBaseModel):
    name: str
    description: str
    parameters: Any  # JSON Schema
```

----------------------------------------

TITLE: Parsing AG-UI Input with Express and Zod (TypeScript)
DESCRIPTION: This snippet sets up a basic Express server to receive POST requests at '/awp'. It uses `express.json()` to parse the request body and then validates it against the `RunAgentInputSchema` from `@ag-ui/core` using Zod. If validation fails, it returns a 422 Unprocessable Entity error; otherwise, it sends a success message.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/server.mdx#_snippet_16

LANGUAGE: TypeScript
CODE:
```
import express, { Request, Response } from "express"
import { RunAgentInputSchema, RunAgentInput } from "@ag-ui/core"

const app = express()

app.use(express.json())

app.post("/awp", (req: Request, res: Response) => {
  try {
    // Parse and validate the request body
    const input: RunAgentInput = RunAgentInputSchema.parse(req.body)
    res.json({ message: `Hello World from ${input.threadId}` })
  } catch (error) {
    res.status(422).json({ error: (error as Error).message })
  }
})

app.listen(8000, () => {
  console.log("Server running on http://localhost:8000")
})
```

----------------------------------------

TITLE: Parsing AG-UI Input with FastAPI and Pydantic (Python)
DESCRIPTION: This updated Python code modifies the FastAPI endpoint to automatically parse incoming request bodies into a `RunAgentInput` Pydantic model. It extracts the `thread_id` from the validated input, demonstrating how to handle structured AG-UI protocol requests.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/server.mdx#_snippet_6

LANGUAGE: python
CODE:
```
from fastapi import FastAPI, Request, HTTPException
from ag_ui.core import RunAgentInput, Message

app = FastAPI(title="AG-UI Endpoint")

@app.post("/awp")
async def my_endpoint(input_data: RunAgentInput):
    thread_id = input_data.thread_id

    return { "message": "Hello World from " + thread_id }
```

----------------------------------------

TITLE: Defining and Using Agent Tools (TypeScript)
DESCRIPTION: This snippet demonstrates how to define a tool object with a name, description, and parameters schema, and then pass it to the agent's runAgent method. Tools allow the frontend application to define actions the agent can request, enabling human-in-the-loop workflows. It requires an agent instance.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/agents.mdx#_snippet_4

LANGUAGE: typescript
CODE:
```
// Tool definition
const confirmAction = {
  name: "confirmAction",
  description: "Ask the user to confirm a specific action before proceeding",
  parameters: {
    type: "object",
    properties: {
      action: {
        type: "string",
        description: "The action that needs user confirmation"
      },
      importance: {
        type: "string",
        enum: ["low", "medium", "high", "critical"],
        description: "The importance level of the action"
      },
      details: {
        type: "string",
        description: "Additional details about the action"
      }
    },
    required: ["action"]
  }
}

// Running an agent with tools from the frontend
agent.runAgent({
  tools: [confirmAction], // Frontend-defined tools passed to the agent
  // other parameters
})
```

----------------------------------------

TITLE: Server-Sent Event (SSE) Output Format
DESCRIPTION: This snippet illustrates the standard Server-Sent Event (SSE) format used by the `EventEncoder` for transmitting events. Each event is prefixed with `data:`, followed by its JSON-serialized representation, and terminated by two newline characters (`\n\n`) to signify the end of an event, allowing clients to process a continuous stream.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/python/encoder/overview.mdx#_snippet_3

LANGUAGE: text
CODE:
```
data: {json-serialized event}\n\n
```

----------------------------------------

TITLE: Installing ag-ui-protocol SDK (Bash)
DESCRIPTION: This snippet demonstrates how to install the `ag-ui-protocol` SDK using pip, the Python package installer. It's the first step to set up the development environment for interacting with agent systems.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/python/core/overview.mdx#_snippet_0

LANGUAGE: bash
CODE:
```
pip install ag-ui-protocol
```

----------------------------------------

TITLE: Installing @ag-ui/client Package (Bash)
DESCRIPTION: This command installs the @ag-ui/client package using npm, the standard package manager for Node.js. It is the first step required to use the Agent User Interaction Protocol Client SDK in your project.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/js/client/overview.mdx#_snippet_0

LANGUAGE: bash
CODE:
```
npm install @ag-ui/client
```

----------------------------------------

TITLE: Installing Node.js Project Dependencies
DESCRIPTION: These `npm` commands install the necessary runtime dependencies for the Node.js project, including `express` for the web server, `openai` for API integration, `@ag-ui/core` and `@ag-ui/encoder` for AG-UI event handling, and `uuid` for generating unique IDs. It also installs the TypeScript type definitions for `uuid` as a dev dependency.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/server.mdx#_snippet_11

LANGUAGE: bash
CODE:
```
npm install express openai @ag-ui/core @ag-ui/encoder uuid
npm install @types/uuid --save-dev
```

----------------------------------------

TITLE: Installing ag-ui-protocol Package (Bash)
DESCRIPTION: This command installs the `ag-ui-protocol` Python package using pip, making the necessary modules and classes, such as `EventEncoder`, available for use in your Python environment.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/python/encoder/overview.mdx#_snippet_0

LANGUAGE: bash
CODE:
```
pip install ag-ui-protocol
```

----------------------------------------

TITLE: Running the FastAPI Server with Uvicorn (Bash)
DESCRIPTION: This command starts the FastAPI application using Uvicorn, allowing it to serve HTTP requests. The `--reload` flag enables automatic server restarts upon code changes, facilitating development.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/server.mdx#_snippet_3

LANGUAGE: bash
CODE:
```
poetry run uvicorn my_endpoint.main:app --reload
```

----------------------------------------

TITLE: Accessing and Subscribing to Agent State Updates (TypeScript)
DESCRIPTION: This code shows how to access the current state of an agent via agent.state and how to subscribe to the agent's event stream to detect state updates (STATE_DELTA events). The agent state persists across interactions and can store various application or user-specific data. It requires an agent instance and the EventType enum.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/agents.mdx#_snippet_5

LANGUAGE: typescript
CODE:
```
// Accessing agent state
console.log(agent.state.preferences)

// State is automatically updated during agent runs
agent.runAgent().subscribe((event) => {
  if (event.type === EventType.STATE_DELTA) {
    // State has been updated
    console.log("New state:", agent.state)
  }
})
```

----------------------------------------

TITLE: Accessing and Modifying Agent Message History (TypeScript)
DESCRIPTION: This snippet illustrates how to access the agent's message history array (agent.messages) and how to add a new message to this history. The message history maintains the conversation context, which is used by the agent for generating responses. It requires an agent instance.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/agents.mdx#_snippet_6

LANGUAGE: typescript
CODE:
```
// Accessing message history
console.log(agent.messages)

// Adding a new user message
agent.messages.push({
  id: "msg_123",
  role: "user",
  content: "Can you explain that in more detail?"
})
```

----------------------------------------

TITLE: Running the Demo Viewer Locally
DESCRIPTION: This snippet provides the commands to set up and run the CopilotKit Demo Viewer locally for development. It first installs project dependencies using pnpm, then starts the development server, making the application accessible via a local URL.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/typescript-sdk/apps/dojo/README.md#_snippet_0

LANGUAGE: Bash
CODE:
```
pnpm install
pnpm run dev
```

----------------------------------------

TITLE: Defining User Confirmation Tool Schema (TypeScript)
DESCRIPTION: Provides the schema definition for a confirmAction tool. It specifies the tool's name, description, and parameters, including an action string (required) and an optional importance enum. This schema is used by the AI agent to understand how to call the tool.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/tools.mdx#_snippet_7

LANGUAGE: TypeScript
CODE:
```
{
  name: "confirmAction",
  description: "Ask the user to confirm an action",
  parameters: {
    type: "object",
    properties: {
      action: {
        type: "string",
        description: "The action to confirm"
      },
      importance: {
        type: "string",
        enum: ["low", "medium", "high", "critical"],
        description: "The importance level"
      }
    },
    required: ["action"]
  }
}
```

----------------------------------------

TITLE: Defining Assistant Message Structure in AG-UI (TypeScript)
DESCRIPTION: Defines the structure for messages sent from the AI assistant to the user. It includes the base fields, sets the role to "assistant", and allows for optional text `content` or optional `toolCalls` if the assistant is invoking tools. An optional `name` can identify the assistant.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/messages.mdx#_snippet_2

LANGUAGE: typescript
CODE:
```
interface AssistantMessage {
  id: string
  role: "assistant"
  content?: string // Text response from the assistant (optional if using tool calls)
  name?: string // Optional assistant identifier
  toolCalls?: ToolCall[] // Optional tool calls made by the assistant
}
```

----------------------------------------

TITLE: Installing Dependencies and Running Dojo - Bash
DESCRIPTION: These commands first install all project dependencies using pnpm, then compile the project and start the Dojo development server using Turbo. This allows you to run and test your AG-UI integrations locally.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/middleware.mdx#_snippet_10

LANGUAGE: bash
CODE:
```
# Install dependencies
pnpm install

# Compile the project and run the dojo
turbo run dev
```

----------------------------------------

TITLE: Defining and Passing Frontend Tools to Agent (TypeScript)
DESCRIPTION: Illustrates how to define a tool object in the frontend, including its name, description, and JSON Schema parameters, and then pass it as an array to the agent's execution method.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/tools.mdx#_snippet_1

LANGUAGE: typescript
CODE:
```
// Define tools in the frontend
const userConfirmationTool = {
  name: "confirmAction",
  description: "Ask the user to confirm a specific action before proceeding",
  parameters: {
    type: "object",
    properties: {
      action: {
        type: "string",
        description: "The action that needs user confirmation",
      },
      importance: {
        type: "string",
        enum: ["low", "medium", "high", "critical"],
        description: "The importance level of the action",
      },
    },
    required: ["action"],
  },
}

// Pass tools to the agent during execution
agent.runAgent({
  tools: [userConfirmationTool],
  // Other parameters...
})
```

----------------------------------------

TITLE: Setting OpenAI API Key and Running AG-UI Server in Bash
DESCRIPTION: These Bash commands demonstrate how to set the `OPENAI_API_KEY` environment variable, which is required for the OpenAI client in the server to authenticate. Following that, `npx ts-node src/server.ts` executes the TypeScript server file, starting the AG-UI compatible chat agent on `http://localhost:8000`.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/server.mdx#_snippet_19

LANGUAGE: bash
CODE:
```
export OPENAI_API_KEY=your-api-key
npx ts-node src/server.ts
```

----------------------------------------

TITLE: Creating a New Project with Poetry (Bash)
DESCRIPTION: This command initializes a new Python project named 'my-endpoint' using Poetry, specifying Python version compatibility, and then navigates into the newly created project directory.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/server.mdx#_snippet_0

LANGUAGE: bash
CODE:
```
poetry new my-endpoint --python=">=3.12,<4.0" && cd my-endpoint
```

----------------------------------------

TITLE: Apply State Delta Patch (TypeScript)
DESCRIPTION: Code snippet showing how `STATE_DELTA` events are processed in the AG-UI implementation. It uses the `fast-json-patch` library to apply the delta operations to the current state, ensuring immutability and error handling.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/state.mdx#_snippet_7

LANGUAGE: typescript
CODE:
```
case EventType.STATE_DELTA: {
  const { delta } = event as StateDeltaEvent;

  try {
    // Apply the JSON Patch operations to the current state without mutating the original
    const result = applyPatch(state, delta, true, false);
    state = result.newDocument;
    return emitUpdate({ state });
  } catch (error: unknown) {
    console.warn(
      `Failed to apply state patch:\n` +
      `Current state: ${JSON.stringify(state, null, 2)}\n` +
      `Patch operations: ${JSON.stringify(delta, null, 2)}\n` +
      `Error: ${errorMessage}`
    );
    return emitNoUpdate();
  }
}
```

----------------------------------------

TITLE: Defining Base Message Structure in AG-UI (TypeScript)
DESCRIPTION: Defines the fundamental structure for all messages in the AG-UI protocol. It includes a unique identifier, the sender's role, optional text content, and an optional sender name. This interface serves as the base for specific message types.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/messages.mdx#_snippet_0

LANGUAGE: typescript
CODE:
```
interface BaseMessage {
  id: string // Unique identifier for the message
  role: string // The role of the sender (user, assistant, system, tool)
  content?: string // Optional text content of the message
  name?: string // Optional name of the sender
}
```

----------------------------------------

TITLE: Define JSON Patch Operation Interface (TypeScript)
DESCRIPTION: Defines the structure for a single JSON Patch operation according to RFC 6902. It includes the operation type (`op`), the target path (`path`), and optional fields like `value` or `from` depending on the operation.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/state.mdx#_snippet_2

LANGUAGE: typescript
CODE:
```
interface JsonPatchOperation {
  op: "add" | "remove" | "replace" | "move" | "copy" | "test"
  path: string // JSON Pointer (RFC 6901) to the target location
  value?: any // The value to apply (for add, replace)
  from?: string // Source path (for move, copy)
}
```

----------------------------------------

TITLE: Frontend State Synchronization with useCoAgent (JSX)
DESCRIPTION: Demonstrates how a React frontend application uses the `useCoAgent` hook from CopilotKit to connect to and manage the agent's shared state in real-time.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/state.mdx#_snippet_9

LANGUAGE: JSX
CODE:
```
// In the frontend React application
const { state: agentState, setState: setAgentState } = useCoAgent({
  name: "agent",
  initialState: { someProperty: "initialValue" },
})
```

----------------------------------------

TITLE: Defining Message Union Type (Python)
DESCRIPTION: Defines the `Message` type as a union of all possible message types in the system (`DeveloperMessage`, `SystemMessage`, `AssistantMessage`, `UserMessage`, `ToolMessage`). It uses `Annotated` and `Field` with a discriminator on the "role" field for type checking and parsing. Requires importing `Message` from `ag_ui.core`.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/python/core/types.mdx#_snippet_7

LANGUAGE: python
CODE:
```
Message = Annotated[
    Union[DeveloperMessage, SystemMessage, AssistantMessage, UserMessage, ToolMessage],
    Field(discriminator="role")
]
```

----------------------------------------

TITLE: Defining ToolCallArgsEvent Interface in TypeScript
DESCRIPTION: Defines the interface for an event streaming arguments for a tool call, including the event type, tool call ID, and a delta string containing a JSON fragment to append to the arguments.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/messages.mdx#_snippet_15

LANGUAGE: typescript
CODE:
```
interface ToolCallArgsEvent {
  type: EventType.TOOL_CALL_ARGS
  toolCallId: string
  delta: string // JSON fragment to append to arguments
}
```

----------------------------------------

TITLE: Defining AG-UI Tool Structure (TypeScript)
DESCRIPTION: Defines the standard interface for AG-UI tools, specifying required properties like name, description, and parameters using JSON Schema to structure arguments.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/tools.mdx#_snippet_0

LANGUAGE: typescript
CODE:
```
interface Tool {
  name: string // Unique identifier for the tool
  description: string // Human-readable explanation of what the tool does
  parameters: {
    // JSON Schema defining the tool's parameters
    type: "object"
    properties: {
      // Tool-specific parameters
    }
    required: string[] // Array of required parameter names
  }
}
```

----------------------------------------

TITLE: Extending AgentConfig and Subclassing AbstractAgent (TypeScript)
DESCRIPTION: Demonstrates how to extend the `AgentConfig` interface with custom options and how to create a subclass of `AbstractAgent` that accepts the extended configuration in its constructor.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/js/client/abstract-agent.mdx#_snippet_2

LANGUAGE: typescript
CODE:
```
interface MyAgentConfig extends AgentConfig {
  myConfigOption: string
}

class MyAgent extends AbstractAgent {
  private myConfigOption: string

  constructor(config: MyAgentConfig) {
    super(config)
    this.myConfigOption = config.myConfigOption
  }
}
```

----------------------------------------

TITLE: Testing the AG-UI Endpoint with cURL (Bash)
DESCRIPTION: This cURL command sends a POST request to the locally running FastAPI endpoint at `http://localhost:8000/awp`. It's used to verify that the server is active and responding correctly.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/server.mdx#_snippet_4

LANGUAGE: bash
CODE:
```
curl -X POST http://localhost:8000/awp
```

----------------------------------------

TITLE: Defining Message Union Type (TypeScript)
DESCRIPTION: Defines a union type `Message` that can represent various types of messages within the system, including developer, system, assistant, user, and tool messages.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/js/core/types.mdx#_snippet_7

LANGUAGE: typescript
CODE:
```
type Message =
  | DeveloperMessage
  | SystemMessage
  | AssistantMessage
  | UserMessage
  | ToolMessage
```

----------------------------------------

TITLE: Defining Messages Snapshot Event in AG-UI (TypeScript)
DESCRIPTION: Defines the structure for the `MESSAGES_SNAPSHOT` event, used to provide a complete state of the conversation messages. It includes the event `type` and a `messages` array containing all current `Message` objects. This is used for initialization or synchronization.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/messages.mdx#_snippet_7

LANGUAGE: typescript
CODE:
```
interface MessagesSnapshotEvent {
  type: EventType.MESSAGES_SNAPSHOT
  messages: Message[] // Complete array of all messages
}
```

----------------------------------------

TITLE: Representing Tool Result Message (TypeScript)
DESCRIPTION: Illustrates the structure of a message object sent back to the agent containing the result of a tool execution, including the result content as a string and a reference to the original tool call ID.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/tools.mdx#_snippet_5

LANGUAGE: typescript
CODE:
```
{
  id: "result-789",
  role: "tool",
  content: "true", // Tool result as a string
  toolCallId: "tool-123" // References the original tool call
}
```

----------------------------------------

TITLE: Initializing and Encoding an Event with EventEncoder (Python)
DESCRIPTION: This Python snippet demonstrates how to initialize the `EventEncoder` class and use its `encode` method to convert a `BaseEvent` object into a string representation. It imports `BaseEvent` from `ag_ui.core` and `EventEncoder` from `ag_ui.encoder` to set up the encoding process.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/python/encoder/overview.mdx#_snippet_1

LANGUAGE: python
CODE:
```
from ag_ui.core import BaseEvent
from ag_ui.encoder import EventEncoder

# Initialize the encoder
encoder = EventEncoder()

# Encode an event
encoded_event = encoder.encode(event)
```

----------------------------------------

TITLE: run Protected Abstract Method Signature (TypeScript)
DESCRIPTION: Signature for the protected abstract `run` method, which must be implemented by subclasses to define the core agent execution logic. It takes `RunAgentInput` and returns `RunAgent`.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/js/client/abstract-agent.mdx#_snippet_7

LANGUAGE: typescript
CODE:
```
protected abstract run(input: RunAgentInput): RunAgent
```

----------------------------------------

TITLE: Example: Encoding a TextMessageContentEvent (Python)
DESCRIPTION: This example demonstrates the complete process of creating a `TextMessageContentEvent` and encoding it using the `EventEncoder`. It shows how to instantiate the event with specific `type`, `message_id`, and `delta` parameters, then encode it to produce an SSE-formatted string output suitable for client consumption.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/python/encoder/overview.mdx#_snippet_2

LANGUAGE: python
CODE:
```
from ag_ui.core import TextMessageContentEvent, EventType
from ag_ui.encoder import EventEncoder

# Create an event
event = TextMessageContentEvent(
    type=EventType.TEXT_MESSAGE_CONTENT,
    message_id="msg_123",
    delta="Hello, world!"
)

# Initialize the encoder
encoder = EventEncoder()

# Encode the event
encoded_event = encoder.encode(event)
print(encoded_event)
# Output: data: {"type":"TEXT_MESSAGE_CONTENT","messageId":"msg_123","delta":"Hello, world!"}\n\n
```

----------------------------------------

TITLE: runAgent Method Signature (TypeScript)
DESCRIPTION: Signature for the primary method `runAgent`, which executes the agent and returns an observable stream of `RuntimeProtocolEvent`. It accepts optional `RunAgentParameters` to configure the execution.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/js/client/abstract-agent.mdx#_snippet_3

LANGUAGE: typescript
CODE:
```
runAgent(parameters?: RunAgentParameters): Observable<RuntimeProtocolEvent>
```

----------------------------------------

TITLE: Initializing HttpAgent in TypeScript
DESCRIPTION: Demonstrates how to create an instance of the `HttpAgent` class, configuring it with a URL and optional headers to connect to a remote agent endpoint.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/agents.mdx#_snippet_1

LANGUAGE: typescript
CODE:
```
import { HttpAgent } from "@ag-ui/client"

const agent = new HttpAgent({
  url: "https://your-agent-endpoint.com/agent",
  headers: {
    Authorization: "Bearer your-api-key",
  },
})
```

----------------------------------------

TITLE: Installing Turbo - Bash
DESCRIPTION: This command installs Turbo using npm. Turbo is a high-performance build system for JavaScript and TypeScript monorepos, optimizing build times and improving developer experience.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/middleware.mdx#_snippet_2

LANGUAGE: bash
CODE:
```
npm i turbo
```

----------------------------------------

TITLE: Defining AgentConfig Interface (TypeScript)
DESCRIPTION: Defines the basic configuration interface for an agent, including optional properties like `agentId`, `description`, `threadId`, `initialMessages`, and `initialState`.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/js/client/abstract-agent.mdx#_snippet_1

LANGUAGE: typescript
CODE:
```
interface AgentConfig {
  agentId?: string // The identifier of the agent
  description?: string // A description of the agent, used by the LLM
  threadId?: string // The conversation thread identifier
  initialMessages?: Message[] // An array of initial messages
  initialState?: State // The initial state of the agent
}
```

----------------------------------------

TITLE: HttpAgent runAgent Method Signature
DESCRIPTION: Signature for the public `runAgent` method, which initiates the agent execution. It accepts optional configuration parameters and returns an observable stream of runtime protocol events.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/js/client/http-agent.mdx#_snippet_3

LANGUAGE: typescript
CODE:
```
runAgent(parameters?: RunHttpAgentConfig): Observable<RuntimeProtocolEvent>
```

----------------------------------------

TITLE: Defining ToolCall Interface in TypeScript
DESCRIPTION: Defines the structure for a tool call object embedded within an assistant message, including a unique ID, type, and function details with name and JSON-encoded arguments.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/messages.mdx#_snippet_11

LANGUAGE: typescript
CODE:
```
interface ToolCall {
  id: string // Unique ID for this tool call
  type: "function" // Type of tool call
  function: {
    name: string // Name of the function to call
    arguments: string // JSON-encoded string of arguments
  }
}
```

----------------------------------------

TITLE: Testing Node.js Endpoint with Curl
DESCRIPTION: This `curl` command sends a POST request to the locally running Express endpoint at `http://localhost:8000/awp`. It's used to verify that the server is active and correctly responding to requests.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/server.mdx#_snippet_14

LANGUAGE: bash
CODE:
```
curl -X POST http://localhost:8000/awp
```

----------------------------------------

TITLE: Installing pnpm - Bash
DESCRIPTION: This command installs pnpm, a fast, disk-space efficient package manager, by downloading and executing its installation script. pnpm is used for managing project dependencies efficiently.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/middleware.mdx#_snippet_3

LANGUAGE: bash
CODE:
```
curl -fsSL https://get.pnpm.io/install.sh | sh -
```

----------------------------------------

TITLE: Defining UI Navigation Tool Schema (TypeScript)
DESCRIPTION: Provides the schema definition for a navigateTo tool. It specifies the tool's name, description, and parameters, including a required destination string and optional params object. This schema allows the agent to request navigation within the application UI.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/tools.mdx#_snippet_9

LANGUAGE: TypeScript
CODE:
```
{
  name: "navigateTo",
  description: "Navigate to a different page or view",
  parameters: {
    type: "object",
    properties: {
      destination: {
        type: "string",
        description: "Destination page or view"
      },
      params: {
        type: "object",
        description: "Optional parameters for the navigation"
      }
    },
    required: ["destination"]
  }
}
```

----------------------------------------

TITLE: Defining ToolCall Type (TypeScript)
DESCRIPTION: Defines the `ToolCall` type, representing a call to a tool made by an agent. It includes an ID, type (always "function"), and details about the function being called.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/js/core/types.mdx#_snippet_8

LANGUAGE: typescript
CODE:
```
type ToolCall = {
  id: string
  type: "function"
  function: FunctionCall
}
```

----------------------------------------

TITLE: Running Node.js Express Server
DESCRIPTION: This command starts the TypeScript Express server using `ts-node`. `ts-node` allows direct execution of TypeScript files without prior compilation, which is convenient for development and testing.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/quickstart/server.mdx#_snippet_13

LANGUAGE: bash
CODE:
```
npx ts-node src/server.ts
```

----------------------------------------

TITLE: Defining ToolCall Class (Python)
DESCRIPTION: Defines the `ToolCall` class, a Pydantic model representing a call made by an agent to a tool. It includes fields for a unique ID, the fixed "function" type, and a nested `FunctionCall` object detailing the specific function and arguments. Requires importing `ToolCall` from `ag_ui.core`.
SOURCE: https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/sdk/python/core/types.mdx#_snippet_8

LANGUAGE: python
CODE:
```
class ToolCall(ConfiguredBaseModel):
    id: str
    type: Literal["function"]
    function: FunctionCall
```