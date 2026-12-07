import { Observable } from 'rxjs'

export interface Message {
  id: string
  role: string
  content: string
}

export interface RunAgentInput {
  threadId: string
  runId: string
  messages: Message[]
  tools: any[]
  context: any[]
  state?: any
  forwardedProps?: any
}

export interface BaseEvent {
  type: string
  timestamp?: number
  rawEvent?: any
  message_id?: string
  delta?: string
}

export class LintSpeechAgent {
  private backendUrl: string
  public messages: Message[] = []

  constructor(backendUrl: string = 'http://localhost:8573') {
    this.backendUrl = backendUrl
  }

  public runAgent(input: RunAgentInput): Observable<BaseEvent> {
    return new Observable<BaseEvent>((observer) => {
      this.runAgentWithBackend(input, observer)
        .catch(error => observer.error(error))
    })
  }

  private async runAgentWithBackend(
    input: RunAgentInput, 
    observer: any
  ): Promise<void> {
    try {
      // Create fetch request to backend
      const response = await fetch(`${this.backendUrl}/awp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream',
        },
        body: JSON.stringify(input),
      })

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }

      const reader = response.body?.getReader()
      if (!reader) {
        throw new Error('No response body reader available')
      }

      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const eventData = JSON.parse(line.slice(6))
              observer.next(eventData)
            } catch (e) {
              console.warn('Failed to parse SSE data:', line)
            }
          }
        }
      }

      observer.complete()
    } catch (error) {
      console.error('Error in LintSpeechAgent:', error)
      observer.error(error)
    }
  }
}

// Helper function to create agent instance
export function createLintSpeechAgent(backendUrl?: string): LintSpeechAgent {
  return new LintSpeechAgent(backendUrl)
} 