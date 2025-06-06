TITLE: Implementing OpenAI Agent with AG-UI in TypeScript
DESCRIPTION: This TypeScript code defines the OpenAIAgent class, extending AbstractAgent from @ag-ui/client. It initializes an OpenAI client, converts AG-UI messages to the OpenAI format, sends them for streaming completion, and emits AG-UI events (RUN_STARTED, TEXT_MESSAGE_START, TEXT_MESSAGE_CONTENT, TEXT_MESSAGE_END, RUN_FINISHED) based on the OpenAI response stream. It requires the @ag-ui/client and openai npm packages.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/connect.mdx#_snippet_2

LANGUAGE: typescript
CODE:
```
// src/openai-agent.ts
import {
  AbstractAgent,
  RunAgent,
  RunAgentInput,
  EventType,
  BaseEvent,
  RunStartedEventSchema,
  TextMessageStartEventSchema,
  TextMessageContentEventSchema,
  TextMessageEndEventSchema,
  RunFinishedEventSchema,
  Message,
} from "@ag-ui/client"
import { Observable } from "rxjs"
import { OpenAI } from "openai"

export class OpenAIAgent extends AbstractAgent {
  private client: OpenAI

  constructor(apiKey?: string) {
    super()
    this.client = new OpenAI({ apiKey: apiKey || process.env.OPENAI_API_KEY })
  }

  protected run(input: RunAgentInput): RunAgent {
    return () => {
      return new Observable<BaseEvent>((observer) => {
        // 1) Emit RUN_STARTED
        observer.next(
          RunStartedEventSchema.parse({
            type: EventType.RUN_STARTED,
            threadId: input.threadId,
            runId: input.runId,
          })
        )

        // Convert AG-UI messages to OpenAI format
        const openaiMessages = input.messages
          .filter((msg: Message) =>
            ["user", "system", "assistant"].includes(msg.role)
          )
          .map((msg: Message) => ({
            role: msg.role as "user" | "system" | "assistant",
            content: msg.content || "",
          }))

        // Generate a message ID for the assistant's response
        const messageId = Date.now().toString()

        // Emit message start event
        observer.next(
          TextMessageStartEventSchema.parse({
            type: EventType.TEXT_MESSAGE_START,
            messageId,
            role: "assistant",
          })
        )

        // Create a streaming completion request
        this.client.chat.completions
          .create({
            model: "gpt-3.5-turbo",
            messages: openaiMessages,
            stream: true,
          })
          .then(async (stream) => {
            try {
              // Process the streaming response
              for await (const chunk of stream) {
                if (chunk.choices[0]?.delta?.content) {
                  const content = chunk.choices[0].delta.content
                  observer.next(
                    TextMessageContentEventSchema.parse({
                      type: EventType.TEXT_MESSAGE_CONTENT,
                      messageId,
                      delta: content,
                    })
                  )
                }
              }

              // Emit message end event
              observer.next(
                TextMessageEndEventSchema.parse({
                  type: EventType.TEXT_MESSAGE_END,
                  messageId,
                })
              )

              // Emit RUN_FINISHED and complete
              observer.next(
                RunFinishedEventSchema.parse({
                  type: EventType.RUN_FINISHED,
                  threadId: input.threadId,
                  runId: input.runId,
                })
              )

              observer.complete()
            } catch (error) {
              observer.error(error)
            }
          })
          .catch((error) => {
            observer.error(error)
          })

        // Return a cleanup function
        return () => {
          // Nothing to clean up for OpenAI
        }
      })
    }
  }
}
```

----------------------------------------

TITLE: runAgent Method Signature - TypeScript
DESCRIPTION: This is the signature for the primary public method used to execute the agent. It takes optional parameters and returns an Observable stream of RuntimeProtocolEvent.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/abstract-agent.mdx#_snippet_3

LANGUAGE: typescript
CODE:
```
runAgent(parameters?: RunAgentParameters): Observable<RuntimeProtocolEvent>
```

----------------------------------------

TITLE: Initializing and Running AG-UI Agent with OpenAI (TypeScript)
DESCRIPTION: This snippet demonstrates the main entry point for an AG-UI application using an `OpenAIAgent`. It initializes the agent, sets up an initial message, triggers a run, and subscribes to the observable stream to log events, errors, and completion.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/connect.mdx#_snippet_3

LANGUAGE: typescript
CODE:
```
// src/index.ts
import { OpenAIAgent } from "./openai-agent"

// Create an instance of our agent
const openAIAgent = new OpenAIAgent()

// Example: Set up some initial messages
openAIAgent.messages = [
  {
    id: "1",
    role: "user",
    content: "What can you tell me about the Agent User Interaction Protocol?"
  }
]

// Make a request to OpenAI through AG-UI
const run = openAIAgent.runAgent({
  runId: "run1"
})

// Subscribe to the observable to see events
run.subscribe({
  next: (event) => console.log("Event:", event),
  error: (err) => console.error("Error:", err),
  complete: () => console.log("Stream complete")
})
```

----------------------------------------

TITLE: Implementing AG-UI Agent Protocol in TypeScript
DESCRIPTION: Shows how to create a custom agent by extending `AbstractAgent` and implementing the `run` method to return an observable stream of `BaseEvent` objects, demonstrating the core agent execution interface.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/architecture.mdx#_snippet_0

LANGUAGE: TypeScript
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

TITLE: Implementing AG-UI Chat Endpoint with FastAPI
DESCRIPTION: This Python code defines a FastAPI endpoint that accepts AG-UI RunAgentInput, initializes an OpenAI client, streams chat completions, and encodes the responses as AG-UI events (RunStarted, TextMessageStart, TextMessageContent, TextMessageEnd, RunFinished) using the ag_ui.encoder.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_8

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

TITLE: Implement Basic Chat Endpoint with OpenAI and SSE (TypeScript)
DESCRIPTION: Sets up an Express server endpoint (/awp) that receives AG-UI RunAgentInput, validates it, initializes an OpenAI client, streams chat completions, and encodes the responses as AG-UI events using Server-Sent Events (SSE). It handles message processing, event encoding, and streaming the assistant's response back to the client.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_18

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

TITLE: Applying State Deltas with fast-json-patch - TypeScript
DESCRIPTION: Demonstrates the TypeScript implementation for applying STATE_DELTA events using the fast-json-patch library. It applies the patch operations to the current state, updates the state with the result, and handles potential errors during the patch application process.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/state.mdx#_snippet_7

LANGUAGE: TypeScript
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

TITLE: Initializing CopilotKit Shared State in React (JSX)
DESCRIPTION: Demonstrates how to use the `useCoAgent` hook in a React frontend application to establish a connection to the agent's shared state. This hook provides the current state and a function to update it, enabling bidirectional synchronization.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/state.mdx#_snippet_9

LANGUAGE: jsx
CODE:
```
// In the frontend React application
const { state: agentState, setState: setAgentState } = useCoAgent({
  name: "agent",
  initialState: { someProperty: "initialValue" },
})
```

----------------------------------------

TITLE: Example Conversation with Tool Usage (Typescript)
DESCRIPTION: Presents a complete example of a conversation history array demonstrating the flow of messages involving tool usage. It includes a user query, an assistant response with a tool call, a tool result message, and the assistant's final response incorporating the tool result.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/messages.mdx#_snippet_17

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

TITLE: Define Tool with CopilotKit Hook (React/TSX)
DESCRIPTION: Shows how to define an AG-UI tool (`confirmAction`) within a React component using the `useCopilotAction` hook from CopilotKit. It specifies the tool's name, description, parameters (action string), and an asynchronous handler function that calls `showConfirmDialog` and returns "approved" or "rejected".
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/tools.mdx#_snippet_8

LANGUAGE: tsx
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

TITLE: Running HttpAgent and Handling Events (TypeScript)
DESCRIPTION: Demonstrates how to create an `HttpAgent` instance, optionally set initial messages, execute the agent's `runAgent` method, and subscribe to the observable output to process different event types, such as `TEXT_MESSAGE_CONTENT`.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/agents.mdx#_snippet_7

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

TITLE: Running AG-UI HttpAgent Client in TypeScript
DESCRIPTION: Demonstrates creating an instance of `HttpAgent` with a URL and IDs, calling the `runAgent` method with parameters, and subscribing to the resulting observable to handle different event types streamed from the agent endpoint.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/architecture.mdx#_snippet_1

LANGUAGE: TypeScript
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

TITLE: Defining BaseEvent Type in TypeScript
DESCRIPTION: Defines the base type for all events in the protocol, including common properties like the event type, an optional timestamp, and optional raw event data.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/events.mdx#_snippet_1

LANGUAGE: typescript
CODE:
```
type BaseEvent = {
  type: EventType // Discriminator field
  timestamp?: number
  rawEvent?: any
}
```

----------------------------------------

TITLE: Defining the BaseEvent Interface in TypeScript
DESCRIPTION: This TypeScript interface defines the basic structure for all events within the AG-UI system. It includes a mandatory `type` property to identify the event, an optional `timestamp` for when the event occurred, and an optional `rawEvent` property to potentially hold the original, untransformed event data.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/architecture.mdx#_snippet_2

LANGUAGE: typescript
CODE:
```
interface BaseEvent {
  type: EventType
  timestamp?: number
  rawEvent?: any
}
```

----------------------------------------

TITLE: Defining AgentConfig Interface - TypeScript
DESCRIPTION: This interface defines the standard configuration options available for all agents extending AbstractAgent, including optional identifiers, descriptions, thread IDs, initial messages, and initial state.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/abstract-agent.mdx#_snippet_1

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

TITLE: Example JSON Patch Add Operation - JSON
DESCRIPTION: Provides a JSON example demonstrating the 'add' operation in JSON Patch. It shows how to add a nested object { "theme": "dark" } at the path "/user/preferences".
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/state.mdx#_snippet_3

LANGUAGE: JSON
CODE:
```
{ "op": "add", "path": "/user/preferences", "value": { "theme": "dark" } }
```

----------------------------------------

TITLE: Defining and Using Tools with AG-UI Agent (TypeScript)
DESCRIPTION: This snippet demonstrates how to define a tool object with a name, description, and structured parameters using a JSON schema-like structure. It then shows how to pass an array containing this tool definition to the `agent.runAgent` method, allowing the agent to invoke frontend-defined actions.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/agents.mdx#_snippet_4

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

TITLE: Converting AG-UI Messages to OpenAI Format in TypeScript
DESCRIPTION: Provides an example of how to transform an array of AG-UI messages into the format expected by the OpenAI API, filtering relevant roles and mapping fields, including nested tool call structures.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/messages.mdx#_snippet_6

LANGUAGE: TypeScript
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

TITLE: Defining ToolCall Type (TypeScript)
DESCRIPTION: Represents a call to a tool made by an agent. It includes a unique identifier, specifies the type as 'function', and contains details about the function being called via the `FunctionCall` type.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/types.mdx#_snippet_8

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

TITLE: Implementing Custom Agent Logic by Extending AbstractAgent
DESCRIPTION: Provides another example of extending AbstractAgent, focusing on the structure where custom properties and methods can be added, and highlighting the protected run method where the core agent logic is implemented.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/agents.mdx#_snippet_2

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

TITLE: Define Image Generation Tool Schema (TypeScript)
DESCRIPTION: Provides the schema definition for a `generateImage` tool. It includes the tool's name, description, and parameters schema using JSON Schema format, specifying the `prompt` (required string), `style` (optional string), and `dimensions` (optional object with width/height numbers) parameters.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/tools.mdx#_snippet_12

LANGUAGE: typescript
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

TITLE: Accessing and Monitoring Agent State in AG-UI (TypeScript)
DESCRIPTION: This code illustrates how to access the agent's current state directly via the `agent.state` property. It also shows how to subscribe to the agent's event stream and listen for `STATE_DELTA` events, which indicate that the agent's state has been incrementally updated during a run.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/agents.mdx#_snippet_5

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

TITLE: Example Assistant Message with Tool Calls (Typescript)
DESCRIPTION: Provides a concrete example of an assistant message object that includes a "toolCalls" array containing a single "ToolCall" object. It demonstrates how the "id", "role", "content", and "toolCalls" properties are used to represent an assistant's response that initiates a tool execution.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/messages.mdx#_snippet_12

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

TITLE: Accessing and Modifying Agent Message History in AG-UI (TypeScript)
DESCRIPTION: This snippet demonstrates how to access the agent's conversational message history, which is stored as an array in `agent.messages`. It also shows how to add a new message object to this history, typically used for incorporating user input into the conversation context.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/agents.mdx#_snippet_6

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

TITLE: Parsing AG-UI Input with Express and Zod (TypeScript)
DESCRIPTION: This snippet sets up an Express server to handle POST requests at the /awp endpoint. It uses the RunAgentInputSchema from @ag-ui/core and Zod's parse method to validate the incoming JSON request body. If validation succeeds, it sends a success message; otherwise, it catches the validation error and returns a 422 status with the error message.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_16

LANGUAGE: typescript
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

TITLE: Extending AbstractAgent for Custom Agents (Basic)
DESCRIPTION: Demonstrates the basic structure for creating a custom agent by extending the AbstractAgent class, which provides foundational state management, history tracking, and event processing capabilities.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/agents.mdx#_snippet_0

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

TITLE: Extending AgentConfig and AbstractAgent - TypeScript
DESCRIPTION: This example demonstrates how to extend the AgentConfig interface to add custom configuration options and how to pass this extended configuration to the super constructor in a subclass of AbstractAgent.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/abstract-agent.mdx#_snippet_2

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

TITLE: Defining Assistant Message Structure in TypeScript
DESCRIPTION: Defines the structure for messages sent by the AI assistant, which may contain optional text content, an optional assistant identifier, and an optional array of tool calls made by the assistant.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/messages.mdx#_snippet_2

LANGUAGE: TypeScript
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

TITLE: Defining User Message Structure in TypeScript
DESCRIPTION: Specifies the structure for messages originating from the end user, including the required text input content and the fixed 'user' role.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/messages.mdx#_snippet_1

LANGUAGE: TypeScript
CODE:
```
interface UserMessage {
  id: string
  role: "user"
  content: string // Text input from the user
  name?: string // Optional user identifier
}
```

----------------------------------------

TITLE: Initialize and Use EventEncoder (Python)
DESCRIPTION: Demonstrates the basic steps to initialize the `EventEncoder` class and use its `encode` method to convert a `BaseEvent` object into a string representation.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/encoder/overview.mdx#_snippet_0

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

TITLE: Defining Tool Message Structure in TypeScript
DESCRIPTION: Describes the structure for messages containing the results of tool executions, including the required result content and the identifier of the tool call this message is responding to.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/messages.mdx#_snippet_4

LANGUAGE: TypeScript
CODE:
```
interface ToolMessage {
  id: string
  role: "tool"
  content: string // Result from the tool execution
  toolCallId: string // ID of the tool call this message responds to
}
```

----------------------------------------

TITLE: Accessing State, Messages, and Cloning Agent (TypeScript)
DESCRIPTION: Illustrates how to access the current state and message history stored within an agent instance. It also demonstrates how to create a deep copy of the agent, including its current state and messages, using the `clone` method.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/agents.mdx#_snippet_9

LANGUAGE: typescript
CODE:
```
// Access current state
console.log(agent.state)

// Access messages
console.log(agent.messages)

// Clone an agent with its state
const clonedAgent = agent.clone()
```

----------------------------------------

TITLE: AG-UI Tool Result Message (TypeScript)
DESCRIPTION: This snippet illustrates the structure of a message sent from the frontend back to the agent containing the result of a tool execution. It has a `tool` role, includes the result as string `content`, and references the original `toolCallId`.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/tools.mdx#_snippet_7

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

TITLE: Defining RunAgentInput Class in Python
DESCRIPTION: Defines the `RunAgentInput` class, which represents the input parameters for running an agent. This class is used as the body for the HTTP API POST request. It includes properties like thread ID, run ID, agent state, message list, tool list, context list, and forwarded properties.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/types.mdx#_snippet_0

LANGUAGE: python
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

TITLE: Defining System Message Structure in TypeScript
DESCRIPTION: Outlines the structure for system messages, which provide instructions or context to the agent and include required text content.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/messages.mdx#_snippet_3

LANGUAGE: TypeScript
CODE:
```
interface SystemMessage {
  id: string
  role: "system"
  content: string // Instructions or context for the agent
  name?: string // Optional identifier
}
```

----------------------------------------

TITLE: Defining Tool Type (TypeScript)
DESCRIPTION: Defines the structure for a tool that an agent can invoke. It includes the tool's name, a description of its functionality, and a JSON Schema object specifying the parameters required for the tool.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/types.mdx#_snippet_11

LANGUAGE: typescript
CODE:
```
type Tool = {
  name: string
  description: string
  parameters: any // JSON Schema
}
```

----------------------------------------

TITLE: Streaming AG-UI Events with Express SSE (TypeScript)
DESCRIPTION: This snippet extends the previous Express endpoint to support Server-Sent Events (SSE). After validating the request body using RunAgentInputSchema, it sets the necessary SSE headers. It then uses EventEncoder from @ag-ui/encoder to format and send RUN_STARTED and RUN_FINISHED events back to the client over the SSE connection before ending the response.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_17

LANGUAGE: typescript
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

TITLE: Defining AG-UI Tool Structure (TypeScript)
DESCRIPTION: This snippet defines the TypeScript interface for a Tool in AG-UI. It specifies the required fields: `name` (unique identifier), `description` (human-readable purpose), and `parameters` (a JSON Schema defining expected arguments).
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/tools.mdx#_snippet_0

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

TITLE: Configuring HttpAgent with AgentConfig (TypeScript)
DESCRIPTION: Defines the `AgentConfig` interface, outlining properties like `agentId`, `description`, `threadId`, `initialMessages`, and `initialState`. It then shows an example of passing an object conforming to this interface to the `HttpAgent` constructor for initial configuration.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/agents.mdx#_snippet_8

LANGUAGE: typescript
CODE:
```
interface AgentConfig {
  agentId?: string // Unique identifier for the agent
  description?: string // Human-readable description
  threadId?: string // Conversation thread identifier
  initialMessages?: Message[] // Initial messages
  initialState?: State // Initial state object
}

// Using the configuration
const agent = new HttpAgent({
  agentId: "my-agent-123",
  description: "A helpful assistant",
  threadId: "thread-456",
  initialMessages: [
    { id: "1", role: "system", content: "You are a helpful assistant." },
  ],
  initialState: { preferredLanguage: "English" },
})
```

----------------------------------------

TITLE: Defining AssistantMessage Class in Python
DESCRIPTION: Defines the `AssistantMessage` class, used for messages sent by an assistant. It inherits from `BaseMessage` and sets the role to 'assistant'. It can optionally include string content or a list of tool calls.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/types.mdx#_snippet_4

LANGUAGE: python
CODE:
```
class AssistantMessage(BaseMessage):
    role: Literal["assistant"]
    content: Optional[str] = None
    tool_calls: Optional[List[ToolCall]] = None
```

----------------------------------------

TITLE: Add AG-UI Event Streaming (SSE)
DESCRIPTION: Updates the FastAPI endpoint to stream AG-UI events using Server-Sent Events (SSE). It demonstrates sending RunStartedEvent and RunFinishedEvent using the provided EventEncoder.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_7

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

TITLE: Defining CustomEvent Class in Python
DESCRIPTION: Defines the `CustomEvent` class, inheriting from `BaseEvent`, used for application-specific custom events. It includes fields for the event `type`, `name`, and an arbitrary `value`.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/events.mdx#_snippet_17

LANGUAGE: python
CODE:
```
class CustomEvent(BaseEvent):
    type: Literal[EventType.CUSTOM]
    name: str
    value: Any
```

----------------------------------------

TITLE: Defining and Passing Frontend Tools (TypeScript)
DESCRIPTION: This example demonstrates how to define a specific tool (`userConfirmationTool`) in the frontend with its name, description, and JSON Schema parameters. It then shows how to pass this tool definition to the agent's execution function (`agent.runAgent`).
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/tools.mdx#_snippet_1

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

TITLE: Defining UserMessage Class in Python
DESCRIPTION: Defines the `UserMessage` class, representing a message sent by a user. It inherits from `BaseMessage`, sets the role to 'user', and requires a string content field.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/types.mdx#_snippet_5

LANGUAGE: python
CODE:
```
class UserMessage(BaseMessage):
    role: Literal["user"]
    content: str
```

----------------------------------------

TITLE: Defining Message Type (TypeScript)
DESCRIPTION: Defines the `Message` type as a union of various message types used within the system, such as developer, system, assistant, user, and tool messages. This type represents any valid message structure in the protocol.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/types.mdx#_snippet_7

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

TITLE: Defining RunAgentParameters Interface - TypeScript
DESCRIPTION: This interface specifies the optional parameters that can be provided when calling the runAgent method, such as a run ID, available tools, contextual information, and additional forwarded properties.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/abstract-agent.mdx#_snippet_4

LANGUAGE: typescript
CODE:
```
interface RunAgentParameters {
  runId?: string // Unique ID for this execution run
  tools?: Tool[] // Available tools for the agent
  context?: Context[] // Contextual information
  forwardedProps?: Record<string, any> // Additional properties to forward
}
```

----------------------------------------

TITLE: Defining Message Union Type in Python
DESCRIPTION: Defines the `Message` type alias, which is a union of all possible message types (`DeveloperMessage`, `SystemMessage`, `AssistantMessage`, `UserMessage`, `ToolMessage`). It uses a discriminator field ('role') to distinguish between message types.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/types.mdx#_snippet_7

LANGUAGE: python
CODE:
```
Message = Annotated[
    Union[DeveloperMessage, SystemMessage, AssistantMessage, UserMessage, ToolMessage],
    Field(discriminator="role")
]
```

----------------------------------------

TITLE: AG-UI Tool Call Start Event (TypeScript)
DESCRIPTION: This snippet shows the structure of the `TOOL_CALL_START` event, which signals the beginning of a tool invocation by the agent. It includes a unique `toolCallId`, the `toolCallName`, and an optional `parentMessageId` linking it to a previous message.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/tools.mdx#_snippet_2

LANGUAGE: typescript
CODE:
```
{
  type: EventType.TOOL_CALL_START,
  toolCallId: "tool-123",
  toolCallName: "confirmAction",
  parentMessageId: "msg-456" // Optional reference to a message
}
```

----------------------------------------

TITLE: Illustrating Text Message Streaming Sequence (Mermaid)
DESCRIPTION: This diagram visualizes the sequence of events exchanged between an Agent and a Client to stream text messages. It shows the initial TextMessageStart event, followed by multiple TextMessageContent events for incremental delivery, and concluding with a TextMessageEnd event.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/events.mdx#_snippet_1

LANGUAGE: mermaid
CODE:
```
sequenceDiagram
    participant Agent
    participant Client

    Note over Agent,Client: Message begins
    Agent->>Client: TextMessageStart

    loop Content streaming
        Agent->>Client: TextMessageContent
    end

    Note over Agent,Client: Message completes
    Agent->>Client: TextMessageEnd
```

----------------------------------------

TITLE: Defining HttpAgent Configuration Interface in Typescript
DESCRIPTION: Defines the structure for the configuration object required when creating an HttpAgent instance. It extends AgentConfig and includes the mandatory 'url' endpoint and optional 'headers'.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/http-agent.mdx#_snippet_1

LANGUAGE: typescript
CODE:
```
interface HttpAgentConfig extends AgentConfig {
  url: string // Endpoint URL for the agent service
  headers?: Record<string, string> // Optional HTTP headers
}
```

----------------------------------------

TITLE: Defining EventType Enum in Python
DESCRIPTION: The `EventType` enum defines all possible event types in the system, representing the different kinds of events that can occur during an agent run.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/events.mdx#_snippet_0

LANGUAGE: python
CODE:
```
class EventType(str, Enum):
    TEXT_MESSAGE_START = "TEXT_MESSAGE_START"
    TEXT_MESSAGE_CONTENT = "TEXT_MESSAGE_CONTENT"
    TEXT_MESSAGE_END = "TEXT_MESSAGE_END"
    TOOL_CALL_START = "TOOL_CALL_START"
    TOOL_CALL_ARGS = "TOOL_CALL_ARGS"
    TOOL_CALL_END = "TOOL_CALL_END"
    STATE_SNAPSHOT = "STATE_SNAPSHOT"
    STATE_DELTA = "STATE_DELTA"
    MESSAGES_SNAPSHOT = "MESSAGES_SNAPSHOT"
    RAW = "RAW"
    CUSTOM = "CUSTOM"
    RUN_STARTED = "RUN_STARTED"
    RUN_FINISHED = "RUN_FINISHED"
    RUN_ERROR = "RUN_ERROR"
    STEP_STARTED = "STEP_STARTED"
    STEP_FINISHED = "STEP_FINISHED"
```

----------------------------------------

TITLE: Parse AG-UI Input with FastAPI
DESCRIPTION: Modifies the FastAPI endpoint to accept and automatically validate incoming request bodies against the AG-UI RunAgentInput Pydantic model, demonstrating how to access structured input data.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_6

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

TITLE: Defining TextMessageContentEvent Type in TypeScript
DESCRIPTION: Defines the event type representing a chunk of content within a streaming text message, extending BaseEvent and including the message identifier and the non-empty text delta.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/events.mdx#_snippet_8

LANGUAGE: typescript
CODE:
```
type TextMessageContentEvent = BaseEvent & {
  type: EventType.TEXT_MESSAGE_CONTENT
  messageId: string
  delta: string // Non-empty string
}
```

----------------------------------------

TITLE: Defining ToolCall Class in Python
DESCRIPTION: Defines the `ToolCall` class, a data model representing a call to a tool made by an agent. It includes properties for a unique ID, the fixed 'function' type, and details about the function being called (`FunctionCall`).
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/types.mdx#_snippet_8

LANGUAGE: python
CODE:
```
class ToolCall(ConfiguredBaseModel):
    id: str
    type: Literal["function"]
    function: FunctionCall
```

----------------------------------------

TITLE: Defining FunctionCall Class in Python
DESCRIPTION: Defines the `FunctionCall` class, a data model nested within `ToolCall` that represents the specific function being called. It includes properties for the function's name and its arguments as a JSON-encoded string.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/types.mdx#_snippet_9

LANGUAGE: python
CODE:
```
class FunctionCall(ConfiguredBaseModel):
    name: str
    arguments: str
```

----------------------------------------

TITLE: Defining FunctionCall Type (TypeScript)
DESCRIPTION: Specifies the details of a function call within a `ToolCall`. It includes the name of the function to be executed and a JSON-encoded string containing the arguments required for that function.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/types.mdx#_snippet_9

LANGUAGE: typescript
CODE:
```
type FunctionCall = {
  name: string
  arguments: string
}
```

----------------------------------------

TITLE: Defining BaseEvent Class in Python
DESCRIPTION: All events inherit from the `BaseEvent` class, which provides common properties shared across all event types, such as type, timestamp, and raw event data.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/events.mdx#_snippet_1

LANGUAGE: python
CODE:
```
class BaseEvent(ConfiguredBaseModel):
    type: EventType
    timestamp: Optional[int] = None
    raw_event: Optional[Any] = None
```

----------------------------------------

TITLE: Defining Tool Class in Python
DESCRIPTION: Defines the `Tool` class, a data model representing a tool that an agent can call. It includes properties for the tool's name, a description of its functionality, and a JSON Schema defining its parameters.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/types.mdx#_snippet_11

LANGUAGE: python
CODE:
```
class Tool(ConfiguredBaseModel):
    name: str
    description: str
    parameters: Any  # JSON Schema
```

----------------------------------------

TITLE: Create Basic FastAPI Endpoint
DESCRIPTION: Defines a simple FastAPI application with a POST endpoint at '/awp' that returns a static JSON message. This serves as the starting point for the AG-UI compatible server.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_2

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

TITLE: Emitting State Updates from LangGraph Agent (Python)
DESCRIPTION: Shows a Python function within a LangGraph agent that updates a state object and then uses `copilotkit_emit_state` to send the updated state to the connected frontend. This facilitates real-time synchronization of the agent's progress or findings.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/state.mdx#_snippet_10

LANGUAGE: python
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

TITLE: Defining EventType Enum in TypeScript
DESCRIPTION: Defines the enumeration of all possible event types used in the Agent User Interaction Protocol SDK, serving as the discriminator for different event structures.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/events.mdx#_snippet_0

LANGUAGE: typescript
CODE:
```
enum EventType {
  TEXT_MESSAGE_START = "TEXT_MESSAGE_START",
  TEXT_MESSAGE_CONTENT = "TEXT_MESSAGE_CONTENT",
  TEXT_MESSAGE_END = "TEXT_MESSAGE_END",
  TOOL_CALL_START = "TOOL_CALL_START",
  TOOL_CALL_ARGS = "TOOL_CALL_ARGS",
  TOOL_CALL_END = "TOOL_CALL_END",
  STATE_SNAPSHOT = "STATE_SNAPSHOT",
  STATE_DELTA = "STATE_DELTA",
  MESSAGES_SNAPSHOT = "MESSAGES_SNAPSHOT",
  RAW = "RAW",
  CUSTOM = "CUSTOM",
  RUN_STARTED = "RUN_STARTED",
  RUN_FINISHED = "RUN_FINISHED",
  RUN_ERROR = "RUN_ERROR",
  STEP_STARTED = "STEP_STARTED",
  STEP_FINISHED = "STEP_FINISHED"
}
```

----------------------------------------

TITLE: Defining Base Message Structure in TypeScript
DESCRIPTION: Defines the fundamental interface for all message types in the AG-UI protocol, including common fields like a unique identifier, the sender's role, optional text content, and an optional sender name.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/messages.mdx#_snippet_0

LANGUAGE: TypeScript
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

TITLE: Defining the ToolCallArgsEvent Interface (Typescript)
DESCRIPTION: Defines the interface for an event providing arguments during a streamed tool call. It includes the event "type", the "toolCallId" of the call being streamed, and a "delta" string containing a JSON fragment to be appended to the arguments being built.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/messages.mdx#_snippet_15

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

TITLE: Defining AssistantMessage Type (TypeScript)
DESCRIPTION: Defines the structure for a message originating from an assistant. This type includes a unique identifier, the fixed 'assistant' role, optional string content, an optional name, and an optional array of tool calls made by the assistant.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/types.mdx#_snippet_4

LANGUAGE: typescript
CODE:
```
type AssistantMessage = {
  id: string
  role: "assistant"
  content?: string
  name?: string
  toolCalls?: ToolCall[]
}
```

----------------------------------------

TITLE: Defining Message Role Type (TypeScript)
DESCRIPTION: Represents the possible roles a message sender can have within the conversation or system. This union type enumerates the distinct roles: 'developer', 'system', 'assistant', 'user', and 'tool', categorizing the origin or purpose of a message.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/types.mdx#_snippet_1

LANGUAGE: typescript
CODE:
```
type Role = "developer" | "system" | "assistant" | "user" | "tool"
```

----------------------------------------

TITLE: Defining ToolMessage Type (TypeScript)
DESCRIPTION: Defines the structure for a message originating from a tool, typically as a response to a tool call. This type includes a unique identifier, required string content for the tool's output, the fixed 'tool' role, and the identifier of the tool call this message is responding to.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/types.mdx#_snippet_6

LANGUAGE: typescript
CODE:
```
type ToolMessage = {
  id: string
  content: string
  role: "tool"
  toolCallId: string
}
```

----------------------------------------

TITLE: Defining Messages Snapshot Event in TypeScript
DESCRIPTION: Defines the structure for the `MESSAGES_SNAPSHOT` event, used to send a complete array of all messages in a conversation for synchronization purposes.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/messages.mdx#_snippet_7

LANGUAGE: TypeScript
CODE:
```
interface MessagesSnapshotEvent {
  type: EventType.MESSAGES_SNAPSHOT
  messages: Message[] // Complete array of all messages
}
```

----------------------------------------

TITLE: Providing Messages Snapshot in ag-ui Python
DESCRIPTION: Provides a snapshot of all messages in a conversation. The `messages` property is an array of message objects.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/events.mdx#_snippet_15

LANGUAGE: python
CODE:
```
class MessagesSnapshotEvent(BaseEvent):
    type: Literal[EventType.MESSAGES_SNAPSHOT]
    messages: List[Message]
```

----------------------------------------

TITLE: Defining RunErrorEvent Type in TypeScript
DESCRIPTION: Defines the event type signaling an error during an agent run, extending BaseEvent and including a required error message and an optional error code.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/events.mdx#_snippet_4

LANGUAGE: typescript
CODE:
```
type RunErrorEvent = BaseEvent & {
  type: EventType.RUN_ERROR
  message: string
  code?: string
}
```

----------------------------------------

TITLE: Defining Discriminated Event Union in Python
DESCRIPTION: Defines the main `Event` type as a Pydantic discriminated union using `Annotated` and `Union`. This allows runtime validation and type checking of various specific event types based on the `type` field.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/events.mdx#_snippet_18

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

TITLE: Defining ToolMessage Class in Python
DESCRIPTION: Defines the `ToolMessage` class, a data model representing a message sent from a tool. It includes properties for a unique ID, the fixed 'tool' role, the message content, and the ID of the tool call it responds to.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/types.mdx#_snippet_6

LANGUAGE: python
CODE:
```
class ToolMessage(ConfiguredBaseModel):
    id: str
    role: Literal["tool"]
    content: str
    tool_call_id: str
```

----------------------------------------

TITLE: Define User Confirmation Tool Schema (TypeScript)
DESCRIPTION: Provides the schema definition for a `confirmAction` tool. It includes the tool's name, description, and parameters schema using JSON Schema format, specifying the `action` (required string) and `importance` (optional enum string) parameters.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/tools.mdx#_snippet_9

LANGUAGE: typescript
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

TITLE: Defining StateDeltaEvent Type in TypeScript
DESCRIPTION: Provides a partial update to an agent's state using JSON Patch operations (RFC 6902). The delta property contains an array of patch operations.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/events.mdx#_snippet_14

LANGUAGE: typescript
CODE:
```
type StateDeltaEvent = BaseEvent & {
  type: EventType.STATE_DELTA
  delta: any[] // JSON Patch operations (RFC 6902)
}
```

----------------------------------------

TITLE: Defining STATE_DELTA Event Interface - TypeScript
DESCRIPTION: Defines the TypeScript interface for the STATE_DELTA event in AG-UI. It includes the event type and a 'delta' property containing an array of JSON Patch operations (RFC 6902). This event is used for incremental state updates.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/state.mdx#_snippet_1

LANGUAGE: TypeScript
CODE:
```
interface StateDeltaEvent {
  type: EventType.STATE_DELTA
  delta: JsonPatchOperation[] // Array of JSON Patch operations
}
```

----------------------------------------

TITLE: Providing State Delta Update in ag-ui Python
DESCRIPTION: Provides a partial update to an agent's state using JSON Patch (RFC 6902). The `delta` property is an array of JSON Patch operations.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/events.mdx#_snippet_14

LANGUAGE: python
CODE:
```
class StateDeltaEvent(BaseEvent):
    type: Literal[EventType.STATE_DELTA]
    delta: List[Any]  # JSON Patch (RFC 6902)
```

----------------------------------------

TITLE: Example Encoding a TextMessageContentEvent (Python)
DESCRIPTION: Provides a complete example showing how to create a specific event type (`TextMessageContentEvent`), initialize the `EventEncoder`, encode the event, and print the resulting SSE formatted string.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/encoder/overview.mdx#_snippet_1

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

TITLE: Defining the ToolCall Interface (Typescript)
DESCRIPTION: Describes the structure of a ToolCall object, including its unique ID, type ("function"), and details about the function being called (name and JSON-encoded arguments). This interface is used within assistant messages to indicate actions the agent wants to perform.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/messages.mdx#_snippet_11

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

TITLE: Defining UserMessage Type (TypeScript)
DESCRIPTION: Defines the structure for a message originating from a user. This type includes a unique identifier, the fixed 'user' role, required string content for the message body, and an optional name to identify the user.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/types.mdx#_snippet_5

LANGUAGE: typescript
CODE:
```
type UserMessage = {
  id: string
  role: "user"
  content: string
  name?: string
}
```

----------------------------------------

TITLE: Defining SystemMessage Class in Python
DESCRIPTION: Defines the `SystemMessage` class, representing a message generated by the system. It inherits from `BaseMessage`, sets the role to 'system', and requires a string content field.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/types.mdx#_snippet_3

LANGUAGE: python
CODE:
```
class SystemMessage(BaseMessage):
    role: Literal["system"]
    content: str
```

----------------------------------------

TITLE: Defining SystemMessage Type (TypeScript)
DESCRIPTION: Defines the structure for a message originating from the system. This type includes a unique identifier, the fixed 'system' role, required string content for the message body, and an optional name, potentially indicating a specific system component.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/types.mdx#_snippet_3

LANGUAGE: typescript
CODE:
```
type SystemMessage = {
  id: string
  role: "system"
  content: string
  name?: string
}
```

----------------------------------------

TITLE: Defining RunErrorEvent Class in Python
DESCRIPTION: Signals an error during an agent run. This event provides a message describing the error and an optional error code.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/events.mdx#_snippet_4

LANGUAGE: python
CODE:
```
class RunErrorEvent(BaseEvent):
    type: Literal[EventType.RUN_ERROR]
    message: str
    code: Optional[str] = None
```

----------------------------------------

TITLE: Defining RunFinishedEvent Type in TypeScript
DESCRIPTION: Defines the event type signaling the successful completion of an agent run, extending BaseEvent and including identifiers for the thread and the specific run.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/events.mdx#_snippet_3

LANGUAGE: typescript
CODE:
```
type RunFinishedEvent = BaseEvent & {
  type: EventType.RUN_FINISHED
  threadId: string
  runId: string
}
```

----------------------------------------

TITLE: Example Tool Result Message (Typescript)
DESCRIPTION: Illustrates the structure of a message representing the result of a tool execution. It shows how the message includes an "id", "role" ("tool"), the "content" (the result), and a "toolCallId" to link it back to the specific tool call that generated the result.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/messages.mdx#_snippet_13

LANGUAGE: typescript
CODE:
```
{
  id: "result_789",
  role: "tool",
  content: "168",
  toolCallId: "call_456" // References the original tool call
}
```

----------------------------------------

TITLE: Instantiating HttpAgent for Remote Services
DESCRIPTION: Shows how to create an instance of the HttpAgent, a concrete implementation provided by AG-UI client that connects to remote AI services via an HTTP endpoint. Configuration includes the service URL and optional headers.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/agents.mdx#_snippet_1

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

TITLE: Installing @ag-ui/core package
DESCRIPTION: Installs the core package of the Agent User Interaction Protocol SDK using the npm package manager. This package provides the foundational components for connecting to agent systems.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/overview.mdx#_snippet_0

LANGUAGE: bash
CODE:
```
npm install @ag-ui/core
```

----------------------------------------

TITLE: Defining Text Message Content Event in TypeScript
DESCRIPTION: Outlines the structure for the `TEXT_MESSAGE_CONTENT` event, used to stream chunks of text content (`delta`) for a specific message identified by `messageId`.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/messages.mdx#_snippet_9

LANGUAGE: TypeScript
CODE:
```
interface TextMessageContentEvent {
  type: EventType.TEXT_MESSAGE_CONTENT
  messageId: string
  delta: string // Text chunk to append
}
```

----------------------------------------

TITLE: Defining RunFinishedEvent Class in Python
DESCRIPTION: Signals the successful completion of an agent run. Like the start event, it includes the thread ID and run ID.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/events.mdx#_snippet_3

LANGUAGE: python
CODE:
```
class RunFinishedEvent(BaseEvent):
    type: Literal[EventType.RUN_FINISHED]
    thread_id: str
    run_id: str
```

----------------------------------------

TITLE: Defining RunStartedEvent Type in TypeScript
DESCRIPTION: Defines the event type signaling the beginning of an agent run, extending BaseEvent and including identifiers for the thread and the specific run.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/events.mdx#_snippet_2

LANGUAGE: typescript
CODE:
```
type RunStartedEvent = BaseEvent & {
  type: EventType.RUN_STARTED
  threadId: string
  runId: string
}
```

----------------------------------------

TITLE: Instantiating HttpAgent with Configuration in Typescript
DESCRIPTION: Demonstrates how to create a new instance of the HttpAgent class, providing the necessary configuration object including the agent service URL and optional HTTP headers like authorization.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/http-agent.mdx#_snippet_2

LANGUAGE: typescript
CODE:
```
const agent = new HttpAgent({
  url: "https://api.example.com/v1/agent",
  headers: {
    Authorization: "Bearer your-api-key",
  },
})
```

----------------------------------------

TITLE: Defining JsonPatchOperation Interface - TypeScript
DESCRIPTION: Defines the TypeScript interface for a single JSON Patch operation according to RFC 6902. It specifies the operation type ('op'), the target path ('path') using JSON Pointer, and optional 'value' or 'from' properties depending on the operation.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/state.mdx#_snippet_2

LANGUAGE: TypeScript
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

TITLE: Representing Text Content Chunk in ag-ui Python
DESCRIPTION: Represents a chunk of content in a streaming text message. Requires a non-empty `delta` string. `message_id` matches the ID from TextMessageStartEvent, and `delta` is the text content chunk.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/events.mdx#_snippet_8

LANGUAGE: python
CODE:
```
class TextMessageContentEvent(BaseEvent):
    type: Literal[EventType.TEXT_MESSAGE_CONTENT]
    message_id: str
    delta: str  # Non-empty string

    def model_post_init(self, __context):
        if len(self.delta) == 0:
            raise ValueError("Delta must not be an empty string")
```

----------------------------------------

TITLE: Defining run Protected Method Signature in Typescript
DESCRIPTION: Specifies the signature for the protected run method, which implements the core agent execution logic using HTTP requests. It takes input data and returns a RunAgent result.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/http-agent.mdx#_snippet_8

LANGUAGE: typescript
CODE:
```
protected run(input: RunAgentInput): RunAgent
```

----------------------------------------

TITLE: Defining runAgent Method Signature in Typescript
DESCRIPTION: Specifies the signature for the public runAgent method, which initiates the agent execution. It shows that the method accepts optional configuration parameters and returns an Observable stream of RuntimeProtocolEvent.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/http-agent.mdx#_snippet_3

LANGUAGE: typescript
CODE:
```
runAgent(parameters?: RunHttpAgentConfig): Observable<RuntimeProtocolEvent>
```

----------------------------------------

TITLE: Defining TextMessageStartEvent Type in TypeScript
DESCRIPTION: Defines the event type signaling the beginning of a text message, extending BaseEvent and including a unique message identifier and the role, which is always 'assistant'.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/events.mdx#_snippet_7

LANGUAGE: typescript
CODE:
```
type TextMessageStartEvent = BaseEvent & {
  type: EventType.TEXT_MESSAGE_START
  messageId: string
  role: "assistant"
}
```

----------------------------------------

TITLE: run Protected Method Signature - TypeScript
DESCRIPTION: This is the signature for the protected abstract method that subclasses must implement. It defines the core execution logic of the agent and returns a RunAgent result.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/abstract-agent.mdx#_snippet_7

LANGUAGE: typescript
CODE:
```
protected abstract run(input: RunAgentInput): RunAgent
```

----------------------------------------

TITLE: Defining Context Type (TypeScript)
DESCRIPTION: Represents a piece of contextual information provided to an agent. It consists of a description explaining what the context represents and the actual value of the context as a string.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/types.mdx#_snippet_10

LANGUAGE: typescript
CODE:
```
type Context = {
  description: string
  value: string
}
```

----------------------------------------

TITLE: Defining the ToolCallStartEvent Interface (Typescript)
DESCRIPTION: Defines the interface for an event signaling the start of a streamed tool call. It includes the event "type", a unique "toolCallId", the "toolCallName", and an optional "parentMessageId" to associate it with a preceding message.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/messages.mdx#_snippet_14

LANGUAGE: typescript
CODE:
```
interface ToolCallStartEvent {
  type: EventType.TOOL_CALL_START
  toolCallId: string
  toolCallName: string
  parentMessageId?: string // Optional link to parent message
}
```

----------------------------------------

TITLE: Defining State Type (TypeScript)
DESCRIPTION: Represents the execution state of an agent. The type is defined as `any`, allowing flexibility for agent implementations to store any necessary data structure to manage their state during processing.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/types.mdx#_snippet_12

LANGUAGE: typescript
CODE:
```
type State = any
```

----------------------------------------

TITLE: Create Basic Express Endpoint (TypeScript)
DESCRIPTION: This TypeScript code sets up a basic Express server, configures it to parse JSON requests, and defines a simple POST route at '/awp' that responds with a static JSON message.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_12

LANGUAGE: typescript
CODE:
```
import express from "express"
import { Request, Response } from "express"

const app = express()

app.use(express.json())

app.post("/awp", (req: Request, res: Response) => {
  res.json({ message: "Hello World" })
})

app.listen(8000, () => {
  console.log("Server running on http://localhost:8000")
})
```

----------------------------------------

TITLE: Signaling Text Message End in ag-ui Python
DESCRIPTION: Signals the end of a text message. Includes `message_id` which matches the ID from TextMessageStartEvent.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/events.mdx#_snippet_9

LANGUAGE: python
CODE:
```
class TextMessageEndEvent(BaseEvent):
    type: Literal[EventType.TEXT_MESSAGE_END]
    message_id: str
```

----------------------------------------

TITLE: Defining Role Type Alias in Python
DESCRIPTION: Defines the `Role` type alias using `Literal`, representing the possible roles a message sender can have within the system. The allowed roles are 'developer', 'system', 'assistant', 'user', and 'tool'.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/types.mdx#_snippet_1

LANGUAGE: python
CODE:
```
Role = Literal["developer", "system", "assistant", "user", "tool"]
```

----------------------------------------

TITLE: Defining Text Message Start Event in TypeScript
DESCRIPTION: Specifies the structure for the `TEXT_MESSAGE_START` event, which signals the beginning of a new streamed text message and includes its identifier and role.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/messages.mdx#_snippet_8

LANGUAGE: TypeScript
CODE:
```
interface TextMessageStartEvent {
  type: EventType.TEXT_MESSAGE_START
  messageId: string
  role: string
}
```

----------------------------------------

TITLE: Defining TextMessageStartEvent Class in Python
DESCRIPTION: Signals the start of a text message being generated. It includes a unique message ID and specifies the role as 'assistant'.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/events.mdx#_snippet_7

LANGUAGE: python
CODE:
```
class TextMessageStartEvent(BaseEvent):
    type: Literal[EventType.TEXT_MESSAGE_START]
    message_id: str
    role: Literal["assistant"]
```

----------------------------------------

TITLE: Defining the ToolCallEndEvent Interface (Typescript)
DESCRIPTION: Defines the interface for an event signaling the end of a streamed tool call. It includes the event "type" and the "toolCallId" of the call that has finished streaming.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/messages.mdx#_snippet_16

LANGUAGE: typescript
CODE:
```
interface ToolCallEndEvent {
  type: EventType.TOOL_CALL_END
  toolCallId: string
}
```

----------------------------------------

TITLE: AG-UI Tool Call End Event (TypeScript)
DESCRIPTION: This snippet shows the structure of the `TOOL_CALL_END` event, which signifies that the agent has finished generating the arguments for a tool call. It includes the `toolCallId` to reference the completed call.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/tools.mdx#_snippet_6

LANGUAGE: typescript
CODE:
```
{
  type: EventType.TOOL_CALL_END,
  toolCallId: "tool-123"
}
```

----------------------------------------

TITLE: Defining ToolCallStartEvent Type in TypeScript
DESCRIPTION: Signals the start of a tool call. Provides a unique identifier for the tool call, the name of the tool being called, and an optional ID of the parent message.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/events.mdx#_snippet_10

LANGUAGE: typescript
CODE:
```
type ToolCallStartEvent = BaseEvent & {
  type: EventType.TOOL_CALL_START
  toolCallId: string
  toolCallName: string
  parentMessageId?: string
}
```

----------------------------------------

TITLE: Signaling Tool Call Start in ag-ui Python
DESCRIPTION: Signals the start of a tool call. Properties include a unique `tool_call_id`, the `tool_call_name`, and an optional `parent_message_id`.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/events.mdx#_snippet_10

LANGUAGE: python
CODE:
```
class ToolCallStartEvent(BaseEvent):
    type: Literal[EventType.TOOL_CALL_START]
    tool_call_id: str
    tool_call_name: str
    parent_message_id: Optional[str] = None
```

----------------------------------------

TITLE: Define Data Retrieval Tool Schema (TypeScript)
DESCRIPTION: Provides the schema definition for a `fetchUserData` tool. It includes the tool's name, description, and parameters schema using JSON Schema format, specifying the `userId` (required string) and `fields` (optional array of strings) parameters.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/tools.mdx#_snippet_10

LANGUAGE: typescript
CODE:
```
{
  name: "fetchUserData",
  description: "Retrieve data about a specific user",
  parameters: {
    type: "object",
    properties: {
      userId: {
        type: "string",
        description: "ID of the user"
      },
      fields: {
        type: "array",
        items: {
          type: "string"
        },
        description: "Fields to retrieve"
      }
    },
    required: ["userId"]
  }
}
```

----------------------------------------

TITLE: Defining RunStartedEvent Class in Python
DESCRIPTION: Signals the start of an agent run. This event includes the thread ID and run ID to identify the specific run.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/events.mdx#_snippet_2

LANGUAGE: python
CODE:
```
class RunStartedEvent(BaseEvent):
    type: Literal[EventType.RUN_STARTED]
    thread_id: str
    run_id: str
```

----------------------------------------

TITLE: onError and onFinalize Protected Methods Signatures - TypeScript
DESCRIPTION: These are the signatures for protected lifecycle hook methods that subclasses can override. onError is called when an error occurs during execution, and onFinalize is called upon completion or cancellation for cleanup.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/abstract-agent.mdx#_snippet_10

LANGUAGE: typescript
CODE:
```
protected onError(error: Error): void
protected onFinalize(): void
```

----------------------------------------

TITLE: Define UI Navigation Tool Schema (TypeScript)
DESCRIPTION: Provides the schema definition for a `navigateTo` tool. It includes the tool's name, description, and parameters schema using JSON Schema format, specifying the `destination` (required string) and `params` (optional object) parameters.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/tools.mdx#_snippet_11

LANGUAGE: typescript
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

TITLE: Defining ToolCallEndEvent Type in TypeScript
DESCRIPTION: Signals the end of a tool call. Includes the tool call ID to match the ID from ToolCallStartEvent.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/events.mdx#_snippet_12

LANGUAGE: typescript
CODE:
```
type ToolCallEndEvent = BaseEvent & {
  type: EventType.TOOL_CALL_END
  toolCallId: string
}
```

----------------------------------------

TITLE: Providing State Snapshot in ag-ui Python
DESCRIPTION: Provides a complete snapshot of an agent's state. Contains the full `snapshot` of the state.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/events.mdx#_snippet_13

LANGUAGE: python
CODE:
```
class StateSnapshotEvent(BaseEvent):
    type: Literal[EventType.STATE_SNAPSHOT]
    snapshot: State
```

----------------------------------------

TITLE: Defining STATE_SNAPSHOT Event Interface - TypeScript
DESCRIPTION: Defines the TypeScript interface for the STATE_SNAPSHOT event in AG-UI. It includes the event type and a 'snapshot' property holding the complete state object. This event is used for initial state synchronization or full refreshes.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/state.mdx#_snippet_0

LANGUAGE: TypeScript
CODE:
```
interface StateSnapshotEvent {
  type: EventType.STATE_SNAPSHOT
  snapshot: any // Complete state object
}
```

----------------------------------------

TITLE: Defining TextMessageEndEvent Type in TypeScript
DESCRIPTION: Signals the end of a text message. Includes the message ID to match the ID from TextMessageStartEvent.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/events.mdx#_snippet_9

LANGUAGE: typescript
CODE:
```
type TextMessageEndEvent = BaseEvent & {
  type: EventType.TEXT_MESSAGE_END
  messageId: string
}
```

----------------------------------------

TITLE: Defining StateSnapshotEvent Type in TypeScript
DESCRIPTION: Provides a complete snapshot of an agent's state. The snapshot property holds the complete state data, typically conforming to a StateSchema.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/events.mdx#_snippet_13

LANGUAGE: typescript
CODE:
```
type StateSnapshotEvent = BaseEvent & {
  type: EventType.STATE_SNAPSHOT
  snapshot: any // StateSchema
}
```

----------------------------------------

TITLE: Signaling Tool Call End in ag-ui Python
DESCRIPTION: Signals the end of a tool call. Includes `tool_call_id` which matches the ID from ToolCallStartEvent.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/events.mdx#_snippet_12

LANGUAGE: python
CODE:
```
class ToolCallEndEvent(BaseEvent):
    type: Literal[EventType.TOOL_CALL_END]
    tool_call_id: str
```

----------------------------------------

TITLE: prepareRunAgentInput Protected Method Signature - TypeScript
DESCRIPTION: This is the signature for the protected method that subclasses can override. It is used to prepare the input object for the run method based on the provided RunAgentParameters.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/abstract-agent.mdx#_snippet_9

LANGUAGE: typescript
CODE:
```
protected prepareRunAgentInput(parameters?: RunAgentParameters): RunAgentInput
```

----------------------------------------

TITLE: Representing Tool Call Arguments Chunk in ag-ui Python
DESCRIPTION: Represents a chunk of argument data for a tool call. Includes `tool_call_id` matching the ID from ToolCallStartEvent, and the `delta` argument data chunk.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/events.mdx#_snippet_11

LANGUAGE: python
CODE:
```
class ToolCallArgsEvent(BaseEvent):
    type: Literal[EventType.TOOL_CALL_ARGS]
    tool_call_id: str
    delta: str
```

----------------------------------------

TITLE: Defining Context Class in Python
DESCRIPTION: Defines the `Context` class, a data model representing a piece of contextual information provided to an agent. It includes properties for a description of the context and the actual context value.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/types.mdx#_snippet_10

LANGUAGE: python
CODE:
```
class Context(ConfiguredBaseModel):
    description: str
    value: str
```

----------------------------------------

TITLE: Run FastAPI Server with Uvicorn
DESCRIPTION: Starts the FastAPI application using Uvicorn, specifying the main application object and enabling auto-reloading for development purposes.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_3

LANGUAGE: bash
CODE:
```
poetry run uvicorn my_endpoint.main:app --reload
```

----------------------------------------

TITLE: AG-UI Tool Call Args Event (Delta 1) (TypeScript)
DESCRIPTION: This snippet illustrates the first `TOOL_CALL_ARGS` event in a sequence. These events stream the tool arguments as JSON fragments (`delta`) from the agent to the frontend.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/tools.mdx#_snippet_3

LANGUAGE: typescript
CODE:
```
{
  type: EventType.TOOL_CALL_ARGS,
  toolCallId: "tool-123",
  delta: '{"act'
}
```

----------------------------------------

TITLE: Defining StepStartedEvent Type in TypeScript
DESCRIPTION: Defines the event type signaling the start of a specific step within an agent run, extending BaseEvent and including the name of the step.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/events.mdx#_snippet_5

LANGUAGE: typescript
CODE:
```
type StepStartedEvent = BaseEvent & {
  type: EventType.STEP_STARTED
  stepName: string
}
```

----------------------------------------

TITLE: Defining StepFinishedEvent Class in Python
DESCRIPTION: Signals the completion of a specific step within an agent run. It includes the name of the step that has finished.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/events.mdx#_snippet_6

LANGUAGE: python
CODE:
```
class StepFinishedEvent(BaseEvent):
    type: Literal[EventType.STEP_FINISHED]
    step_name: str
```

----------------------------------------

TITLE: Defining StepStartedEvent Class in Python
DESCRIPTION: Signals the start of a specific step within an agent run. It includes the name of the step that is starting.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/events.mdx#_snippet_5

LANGUAGE: python
CODE:
```
class StepStartedEvent(BaseEvent):
    type: Literal[EventType.STEP_STARTED]
    step_name: str
```

----------------------------------------

TITLE: Example JSON Patch Replace Operation - JSON
DESCRIPTION: Provides a JSON example demonstrating the 'replace' operation in JSON Patch. It shows how to replace the value at the path "/conversation_state" with the string "paused".
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/state.mdx#_snippet_4

LANGUAGE: JSON
CODE:
```
{ "op": "replace", "path": "/conversation_state", "value": "paused" }
```

----------------------------------------

TITLE: Example Agent Proposal State Update (JSON)
DESCRIPTION: Illustrates a JSON object representing an agent's proposed action, intended to be stored in the shared state. This structure allows the frontend to display the proposal for user review or modification.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/state.mdx#_snippet_8

LANGUAGE: json
CODE:
```
{
  "proposal": {
    "action": "send_email",
    "recipient": "client@example.com",
    "content": "Draft email content..."
  }
}
```

----------------------------------------

TITLE: Defining Zod Event Schemas Union in TypeScript
DESCRIPTION: Defines a Zod discriminated union schema for validating various AG UI Protocol event types at runtime. This schema enables runtime validation and provides TypeScript type inference for events.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/events.mdx#_snippet_18

LANGUAGE: typescript
CODE:
```
const EventSchemas = z.discriminatedUnion("type", [
  TextMessageStartEventSchema,
  TextMessageContentEventSchema,
  TextMessageEndEventSchema,
  ToolCallStartEventSchema,
  ToolCallArgsEventSchema,
  ToolCallEndEventSchema,
  StateSnapshotEventSchema,
  StateDeltaEventSchema,
  MessagesSnapshotEventSchema,
  RawEventSchema,
  CustomEventSchema,
  RunStartedEventSchema,
  RunFinishedEventSchema,
  RunErrorEventSchema,
  StepStartedEventSchema,
  StepFinishedEventSchema,
])
```

----------------------------------------

TITLE: Defining State Type Alias in Python
DESCRIPTION: Defines the `State` type alias, which is set to `Any`. This indicates that the state of an agent during execution is flexible and can hold any data structure required by the specific agent implementation.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/types.mdx#_snippet_12

LANGUAGE: python
CODE:
```
State = Any
```

----------------------------------------

TITLE: Defining ToolCallArgsEvent Type in TypeScript
DESCRIPTION: Represents a chunk of argument data for a tool call. Contains the tool call ID to match the ID from ToolCallStartEvent and the argument data chunk.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/events.mdx#_snippet_11

LANGUAGE: typescript
CODE:
```
type ToolCallArgsEvent = BaseEvent & {
  type: EventType.TOOL_CALL_ARGS
  toolCallId: string
  delta: string
}
```

----------------------------------------

TITLE: Defining DeveloperMessage Type (TypeScript)
DESCRIPTION: Defines the structure for a message originating from a developer. This type includes a unique identifier, the fixed 'developer' role, required string content for the message body, and an optional name to identify the specific developer.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/types.mdx#_snippet_2

LANGUAGE: typescript
CODE:
```
type DeveloperMessage = {
  id: string
  role: "developer"
  content: string
  name?: string
}
```

----------------------------------------

TITLE: Defining DeveloperMessage Class in Python
DESCRIPTION: Defines the `DeveloperMessage` class, which represents a message originating from a developer. It inherits from `BaseMessage` and specifies the role as 'developer' and includes a required string content field.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/types.mdx#_snippet_2

LANGUAGE: python
CODE:
```
class DeveloperMessage(BaseMessage):
    role: Literal["developer"]
    content: str
```

----------------------------------------

TITLE: AG-UI Tool Call Args Event (Delta 3) (TypeScript)
DESCRIPTION: This snippet represents the final `TOOL_CALL_ARGS` event, containing the last partial JSON fragment (`delta`) needed to complete the tool arguments.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/tools.mdx#_snippet_5

LANGUAGE: typescript
CODE:
```
{
  type: EventType.TOOL_CALL_ARGS,
  toolCallId: "tool-123",
  delta: 'oy the application to production"}'
}
```

----------------------------------------

TITLE: AG-UI Tool Call Args Event (Delta 2) (TypeScript)
DESCRIPTION: This snippet shows a subsequent `TOOL_CALL_ARGS` event, providing another partial JSON fragment (`delta`) for the tool arguments being streamed.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/tools.mdx#_snippet_4

LANGUAGE: typescript
CODE:
```
{
  type: EventType.TOOL_CALL_ARGS,
  toolCallId: "tool-123",
  delta: 'ion":"Depl'
}
```

----------------------------------------

TITLE: Defining Developer Message Structure in TypeScript
DESCRIPTION: Specifies the structure for internal messages intended for development or debugging purposes, containing required text content.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/messages.mdx#_snippet_5

LANGUAGE: TypeScript
CODE:
```
interface DeveloperMessage {
  id: string
  role: "developer"
  content: string
  name?: string
}
```

----------------------------------------

TITLE: Example Endpoint Response (JSON)
DESCRIPTION: This JSON block shows the expected response body returned by the basic Node.js Express endpoint when tested with the provided curl command.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_15

LANGUAGE: json
CODE:
```
{
  "message": "Hello World"
}
```

----------------------------------------

TITLE: Defining Text Message End Event in TypeScript
DESCRIPTION: Describes the structure for the `TEXT_MESSAGE_END` event, which signals the completion of a streamed text message identified by `messageId`.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/messages.mdx#_snippet_10

LANGUAGE: TypeScript
CODE:
```
interface TextMessageEndEvent {
  type: EventType.TEXT_MESSAGE_END
  messageId: string
}
```

----------------------------------------

TITLE: Defining CustomEvent Type in TypeScript
DESCRIPTION: Used for application-specific custom events. Includes a name for the custom event and a value associated with it.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/events.mdx#_snippet_17

LANGUAGE: typescript
CODE:
```
type CustomEvent = BaseEvent & {
  type: EventType.CUSTOM
  name: string
  value: any
}
```

----------------------------------------

TITLE: Setup Node.js Project with TypeScript
DESCRIPTION: These bash commands guide through creating a new directory for the project, initializing an npm project, installing TypeScript and related development dependencies, and initializing the TypeScript configuration file.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_10

LANGUAGE: bash
CODE:
```
mkdir awp-endpoint && cd awp-endpoint
npm init -y
npm install typescript ts-node @types/node @types/express --save-dev
npx tsc --init
```

----------------------------------------

TITLE: Install Node.js Dependencies
DESCRIPTION: These bash commands install the necessary runtime dependencies for the Node.js endpoint, including express, openai, @ag-ui/core, @ag-ui/encoder, and uuid, along with TypeScript types for uuid.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_11

LANGUAGE: bash
CODE:
```
npm install express openai @ag-ui/core @ag-ui/encoder uuid
npm install @types/uuid --save-dev
```

----------------------------------------

TITLE: Install Dependencies with Poetry
DESCRIPTION: Adds the necessary packages (ag-ui, openai, fastapi, uvicorn) to the project's dependencies using Poetry for building the AG-UI compatible endpoint.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_1

LANGUAGE: bash
CODE:
```
poetry add ag-ui openai fastapi uvicorn
```

----------------------------------------

TITLE: Defining MessagesSnapshotEvent Type in TypeScript
DESCRIPTION: Provides a snapshot of all messages in a conversation. The messages property contains an array of Message objects.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/events.mdx#_snippet_15

LANGUAGE: typescript
CODE:
```
type MessagesSnapshotEvent = BaseEvent & {
  type: EventType.MESSAGES_SNAPSHOT
  messages: Message[]
}
```

----------------------------------------

TITLE: Initializing AG-UI OpenAI Project (Bash)
DESCRIPTION: These bash commands set up a new Node.js project for integrating AG-UI with OpenAI. It creates a directory, initializes npm, installs core and dev dependencies, initializes TypeScript configuration, and creates source directories.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/connect.mdx#_snippet_1

LANGUAGE: bash
CODE:
```
# Create a directory for your project
mkdir awp-openai && cd awp-openai
npm init -y
npm install @ag-ui/client openai rxjs
npm install -D typescript ts-node @types/node
npx tsc --init --target ES2020 --module CommonJS --strict --esModuleInterop --skipLibCheck --outDir dist --rootDir src
mkdir src
```

----------------------------------------

TITLE: Defining RawEvent Type in TypeScript
DESCRIPTION: Used to pass through events from external systems. Includes the original event data and an optional source identifier indicating where the event originated.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/events.mdx#_snippet_16

LANGUAGE: typescript
CODE:
```
type RawEvent = BaseEvent & {
  type: EventType.RAW
  event: any
  source?: string
}
```

----------------------------------------

TITLE: Passing Through Raw Events in ag-ui Python
DESCRIPTION: Used to pass through events from external systems. Contains the original `event` data and an optional `source` identifier.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/events.mdx#_snippet_16

LANGUAGE: python
CODE:
```
class RawEvent(BaseEvent):
    type: Literal[EventType.RAW]
    event: Any
    source: Optional[str] = None
```

----------------------------------------

TITLE: Set OpenAI API Key and Run Server (Bash)
DESCRIPTION: Provides bash commands to set the OPENAI_API_KEY environment variable required by the TypeScript server and then execute the server script using npx ts-node. This is necessary to start the agent endpoint.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_19

LANGUAGE: bash
CODE:
```
export OPENAI_API_KEY=your-api-key
npx ts-node src/server.ts
```

----------------------------------------

TITLE: Configure OpenAI Key and Run Python Server
DESCRIPTION: These bash commands show how to set the OPENAI_API_KEY environment variable required by the OpenAI client and how to run the FastAPI application using uvicorn with auto-reloading.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_9

LANGUAGE: bash
CODE:
```
export OPENAI_API_KEY=your-api-key
poetry run uvicorn my_endpoint.main:app --reload
```

----------------------------------------

TITLE: Setup Python Project with Poetry
DESCRIPTION: Initializes a new Python project directory named 'my-endpoint' and navigates into it using the Poetry dependency manager.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_0

LANGUAGE: bash
CODE:
```
poetry new my-endpoint && cd my-endpoint
```

----------------------------------------

TITLE: Defining RunHttpAgentConfig Interface in Typescript
DESCRIPTION: Defines the interface for the optional parameters passed to the runAgent method. It extends RunAgentParameters and adds an optional AbortController for request cancellation.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/http-agent.mdx#_snippet_4

LANGUAGE: typescript
CODE:
```
interface RunHttpAgentConfig extends RunAgentParameters {
  abortController?: AbortController // For canceling the HTTP request
}
```

----------------------------------------

TITLE: Server-Sent Events (SSE) Output Format
DESCRIPTION: Illustrates the structure of the output generated by the `EventEncoder`, which formats the JSON-serialized event data according to the Server-Sent Events (SSE) protocol.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/encoder/overview.mdx#_snippet_2

LANGUAGE: text
CODE:
```
data: {json-serialized event}\n\n
```

----------------------------------------

TITLE: Run Node.js Server
DESCRIPTION: This bash command executes the TypeScript server file using ts-node, which compiles and runs the code directly without a separate build step.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_13

LANGUAGE: bash
CODE:
```
npx ts-node src/server.ts
```

----------------------------------------

TITLE: Running the AG-UI Agent Application (Bash)
DESCRIPTION: This command executes the TypeScript main entry point file `src/index.ts` using `ts-node`, which allows running TypeScript files directly without prior compilation. It starts the AG-UI agent application.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/connect.mdx#_snippet_4

LANGUAGE: bash
CODE:
```
npx ts-node src/index.ts
```

----------------------------------------

TITLE: Basic Custom Agent Implementation with Event Streaming
DESCRIPTION: A comprehensive example demonstrating how to implement a simple custom agent by extending AbstractAgent. It shows how to use the run method to create an Observable that emits standard AG-UI events like RUN_STARTED, TEXT_MESSAGE_START, TEXT_MESSAGE_CONTENT, TEXT_MESSAGE_END, and RUN_FINISHED for streaming responses.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/agents.mdx#_snippet_3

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

TITLE: Installing @ag-ui/client package (Bash)
DESCRIPTION: This command uses npm, the Node.js package manager, to install the @ag-ui/client package. This package provides the client-side SDK for connecting AI systems to the Agent User Interaction Protocol.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/overview.mdx#_snippet_0

LANGUAGE: bash
CODE:
```
npm install @ag-ui/client
```

----------------------------------------

TITLE: Test Endpoint with Curl
DESCRIPTION: Sends a POST request to the running FastAPI endpoint at http://localhost:8000/awp using the curl command-line tool to verify it's operational.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_4

LANGUAGE: bash
CODE:
```
curl -X POST http://localhost:8000/awp
```

----------------------------------------

TITLE: Test Node.js Endpoint with Curl
DESCRIPTION: This bash command uses curl to send a POST request to the running Node.js Express endpoint at http://localhost:8000/awp to verify that it is active and responding.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_14

LANGUAGE: bash
CODE:
```
curl -X POST http://localhost:8000/awp
```

----------------------------------------

TITLE: Expected Curl Response
DESCRIPTION: The expected JSON output returned by the basic FastAPI endpoint when a POST request is successfully made to the '/awp' route.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/build.mdx#_snippet_5

LANGUAGE: json
CODE:
```
{ "message": "Hello World" }
```

----------------------------------------

TITLE: Example JSON Patch Move Operation - JSON
DESCRIPTION: Provides a JSON example demonstrating the 'move' operation in JSON Patch. It shows how to move the value from the path "/pending_items/0" to the path "/completed_items".
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/state.mdx#_snippet_6

LANGUAGE: JSON
CODE:
```
{ "op": "move", "path": "/completed_items", "from": "/pending_items/0" }
```

----------------------------------------

TITLE: apply Protected Method Signature - TypeScript
DESCRIPTION: This is the signature for the protected method that subclasses can override. It is responsible for processing events emitted during the run and updating the agent's state.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/abstract-agent.mdx#_snippet_8

LANGUAGE: typescript
CODE:
```
protected apply(input: RunAgentInput): ApplyEvents
```

----------------------------------------

TITLE: Sequence Diagram for Agent Run Lifecycle
DESCRIPTION: This diagram illustrates the typical sequence of lifecycle events during an agent run. It shows the mandatory RunStarted event, optional StepStarted/StepFinished events, and the final mandatory event which is either RunFinished (success) or RunError (failure). It visually represents the flow described in the text.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/events.mdx#_snippet_0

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

TITLE: Example JSON Patch Remove Operation - JSON
DESCRIPTION: Provides a JSON example demonstrating the 'remove' operation in JSON Patch. It shows how to remove the value at the path "/temporary_data".
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/concepts/state.mdx#_snippet_5

LANGUAGE: JSON
CODE:
```
{ "op": "remove", "path": "/temporary_data" }
```

----------------------------------------

TITLE: Architecture Diagram - AG-UI Protocol - Mermaid
DESCRIPTION: This Mermaid diagram visualizes the core architecture of the AG-UI protocol, depicting the interaction flow between the front-end application and various AI agents, including communication via a secure proxy.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/introduction.mdx#_snippet_0

LANGUAGE: Mermaid
CODE:
```
flowchart LR
    subgraph "Frontend"
        FE["Front-end"]
    end

    subgraph "Backend"
        A1["AI Agent A"]
        P["Secure Proxy"]
        A2["AI Agent B"]
        A3["AI Agent C"]
    end

    FE <-->|"AG-UI Protocol"| A1
    FE <-->|"AG-UI Protocol"| P
    P <-->|"AG-UI Protocol"| A2
    P <-->|"AG-UI Protocol"| A3

    class P mintStyle;
    classDef mintStyle fill:#E0F7E9,stroke:#66BB6A,stroke-width:2px,color:#000000;

    %% Apply slight border radius to each node
    style FE rx:5, ry:5;
    style A1 rx:5, ry:5;
    style P rx:5, ry:5;
    style A2 rx:5, ry:5;
    style A3 rx:5, ry:5;
```

----------------------------------------

TITLE: clone Method Signature - TypeScript
DESCRIPTION: This is the signature for the public method that creates and returns a deep copy of the current agent instance.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/abstract-agent.mdx#_snippet_6

LANGUAGE: typescript
CODE:
```
clone(): AbstractAgent
```

----------------------------------------

TITLE: Defining StepFinishedEvent Type in TypeScript
DESCRIPTION: Defines the event type signaling the completion of a specific step within an agent run, extending BaseEvent and including the name of the step.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/events.mdx#_snippet_6

LANGUAGE: typescript
CODE:
```
type StepFinishedEvent = BaseEvent & {
  type: EventType.STEP_FINISHED
  stepName: string
}
```

----------------------------------------

TITLE: abortRun Method Signature - TypeScript
DESCRIPTION: This is the signature for the public method used to cancel the currently running agent execution.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/abstract-agent.mdx#_snippet_5

LANGUAGE: typescript
CODE:
```
abortRun(): void
```

----------------------------------------

TITLE: Defining RunAgentInput Type (TypeScript)
DESCRIPTION: Defines the structure for input parameters when running an agent. This type is used as the body for the HTTP API's POST request to initiate an agent run. It includes fields for thread and run identifiers, agent state, conversation messages, available tools, context objects, and additional forwarded properties.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/core/types.mdx#_snippet_0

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

TITLE: Defining abortRun Method Signature in Typescript
DESCRIPTION: Specifies the signature for the public abortRun method, used to cancel the currently executing HTTP request. It takes no arguments and returns void.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/http-agent.mdx#_snippet_5

LANGUAGE: typescript
CODE:
```
abortRun(): void
```

----------------------------------------

TITLE: Setting OpenAI API Key (Bash)
DESCRIPTION: This bash command sets the OpenAI API key as an environment variable. This is a necessary step before running applications that interact with the OpenAI API.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/quickstart/connect.mdx#_snippet_0

LANGUAGE: bash
CODE:
```
# Set your OpenAI API key
export OPENAI_API_KEY=your-api-key-here
```

----------------------------------------

TITLE: Default requestInit Implementation in Typescript
DESCRIPTION: Shows the default implementation logic for the protected requestInit method, setting up a standard POST request with JSON body, specified headers, and associating the AbortController signal.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/http-agent.mdx#_snippet_7

LANGUAGE: typescript
CODE:
```
{
  method: "POST",
  headers: {
    ...this.headers,
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  },
  body: JSON.stringify(input),
  signal: this.abortController.signal,
}
```

----------------------------------------

TITLE: Defining requestInit Protected Method Signature in Typescript
DESCRIPTION: Specifies the signature for the protected requestInit method, which is responsible for configuring the HTTP request options before execution. It takes input data and returns a RequestInit object.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/http-agent.mdx#_snippet_6

LANGUAGE: typescript
CODE:
```
protected requestInit(input: RunAgentInput): RequestInit
```

----------------------------------------

TITLE: Importing HttpAgent in Typescript
DESCRIPTION: Imports the HttpAgent class from the @ag-ui/client library, making it available for use in the current file.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/http-agent.mdx#_snippet_0

LANGUAGE: typescript
CODE:
```
import { HttpAgent } from "@ag-ui/client"
```

----------------------------------------

TITLE: Importing AbstractAgent Class - TypeScript
DESCRIPTION: This snippet shows the standard way to import the AbstractAgent class from the @ag-ui/client package.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/js/client/abstract-agent.mdx#_snippet_0

LANGUAGE: typescript
CODE:
```
import { AbstractAgent } from "@ag-ui/client"
```

----------------------------------------

TITLE: Importing from ag_ui.core in Python
DESCRIPTION: This snippet demonstrates the basic import statement required to access components and functionalities provided by the ag_ui.core package in Python.
SOURCE: https://github.com/ag-ui-protocol/docs/blob/main/sdk/python/core/overview.mdx#_snippet_0

LANGUAGE: python
CODE:
```
from ag_ui.core import ...
```