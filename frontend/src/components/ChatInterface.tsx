import React, { useState, useEffect, useRef } from 'react'
import { LintSpeechAgent } from '../agents/LintSpeechAgent'

// Event types for the streaming protocol
const EventType = {
  TEXT_MESSAGE_START: 'TEXT_MESSAGE_START',
  TEXT_MESSAGE_CONTENT: 'TEXT_MESSAGE_CONTENT', 
  TEXT_MESSAGE_END: 'TEXT_MESSAGE_END',
  RUN_FINISHED: 'RUN_FINISHED'
}

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
  audioUrl?: string
}

interface ChatInterfaceProps {
  agent: LintSpeechAgent
}

export const ChatInterface: React.FC<ChatInterfaceProps> = ({ agent }) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content: 'Hello! I\'m LintSpeech, your AI assistant for voice cloning and speech editing. I can help you:\n\n🎤 Generate speech from text using voice cloning\n✏️ Edit existing speech audio with diffusion models\n\nWhat would you like to do today?',
      timestamp: new Date()
    }
  ])
  const [inputText, setInputText] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [currentStreamingMessage, setCurrentStreamingMessage] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages, currentStreamingMessage])

  const handleSendMessage = async () => {
    if (!inputText.trim() || isLoading) return

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: inputText,
      timestamp: new Date()
    }

    setMessages(prev => [...prev, userMessage])
    setInputText('')
    setIsLoading(true)
    setCurrentStreamingMessage('')

    // Update agent messages
    agent.messages.push({
      id: userMessage.id,
      role: 'user',
      content: userMessage.content
    })

    try {
      // Run the agent
      const runObservable = agent.runAgent({
        threadId: 'lint-speech-thread',
        runId: `run_${Date.now()}`,
        messages: [...messages, userMessage],
        tools: [],
        context: [],
        state: null,
        forwardedProps: null
      })

      let assistantMessage: Message = {
        id: `assistant_${Date.now()}`,
        role: 'assistant',
        content: '',
        timestamp: new Date()
      }

      let messageStarted = false

      runObservable.subscribe({
        next: (event: any) => {
          console.log('Received event:', event)

          switch (event.type) {
            case EventType.TEXT_MESSAGE_START:
              messageStarted = true
              break

            case EventType.TEXT_MESSAGE_CONTENT:
              if (messageStarted) {
                assistantMessage.content += event.delta || ''
                setCurrentStreamingMessage(assistantMessage.content)
              }
              break

            case EventType.TEXT_MESSAGE_END:
              if (messageStarted) {
                setMessages(prev => [...prev, assistantMessage])
                setCurrentStreamingMessage('')
              }
              break

            case EventType.RUN_FINISHED:
              setIsLoading(false)
              break
          }
        },
        error: (error: any) => {
          console.error('Agent error:', error)
          setIsLoading(false)
          setCurrentStreamingMessage('')
          
          const errorMessage: Message = {
            id: `error_${Date.now()}`,
            role: 'assistant',
            content: `❌ Sorry, I encountered an error: ${error.message || 'Unknown error'}`,
            timestamp: new Date()
          }
          setMessages(prev => [...prev, errorMessage])
        },
        complete: () => {
          setIsLoading(false)
          setCurrentStreamingMessage('')
        }
      })
    } catch (error) {
      console.error('Error running agent:', error)
      setIsLoading(false)
      setCurrentStreamingMessage('')
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSendMessage()
    }
  }

  const formatMessageContent = (content: string) => {
    // Simple markdown-like formatting
    return content
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
      .replace(/\n/g, '<br />')
  }

  return (
    <div className="chat-interface">
      <div className="messages-container">
        {messages.map((message) => (
          <div key={message.id} className={`message ${message.role}`}>
            <div className="message-content">
              <div 
                dangerouslySetInnerHTML={{ 
                  __html: formatMessageContent(message.content) 
                }} 
              />
              {message.audioUrl && (
                <div className="audio-player">
                  <audio controls>
                    <source src={message.audioUrl} type="audio/wav" />
                    Your browser does not support the audio element.
                  </audio>
                </div>
              )}
            </div>
            <div className="message-timestamp">
              {message.timestamp.toLocaleTimeString()}
            </div>
          </div>
        ))}
        
        {currentStreamingMessage && (
          <div className="message assistant streaming">
            <div className="message-content">
              <div 
                dangerouslySetInnerHTML={{ 
                  __html: formatMessageContent(currentStreamingMessage) 
                }} 
              />
              <span className="typing-indicator">●</span>
            </div>
          </div>
        )}
        
        <div ref={messagesEndRef} />
      </div>

      <div className="input-container">
        <div className="input-wrapper">
          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Ask me to generate speech or edit audio... (e.g., 'Generate speech from this text: Hello world!')"
            disabled={isLoading}
            rows={3}
          />
          <button
            onClick={handleSendMessage}
            disabled={isLoading || !inputText.trim()}
            className="send-button"
          >
            {isLoading ? '⏳' : '📤'}
          </button>
        </div>
      </div>

      <style>{`
        .chat-interface {
          display: flex;
          flex-direction: column;
          height: 100vh;
          max-width: 800px;
          margin: 0 auto;
          background: white;
          border-radius: 12px;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
          overflow: hidden;
        }

        .messages-container {
          flex: 1;
          overflow-y: auto;
          padding: 20px;
          background: #f8f9fa;
        }

        .message {
          margin-bottom: 16px;
          display: flex;
          flex-direction: column;
        }

        .message.user {
          align-items: flex-end;
        }

        .message.assistant {
          align-items: flex-start;
        }

        .message-content {
          max-width: 70%;
          padding: 12px 16px;
          border-radius: 18px;
          position: relative;
        }

        .message.user .message-content {
          background: #007bff;
          color: white;
        }

        .message.assistant .message-content {
          background: white;
          color: #333;
          border: 1px solid #e1e5e9;
        }

        .message.streaming .message-content {
          border-color: #007bff;
        }

        .message-timestamp {
          font-size: 12px;
          color: #666;
          margin-top: 4px;
          padding: 0 8px;
        }

        .typing-indicator {
          animation: blink 1.4s infinite both;
          color: #007bff;
          margin-left: 4px;
        }

        @keyframes blink {
          0%, 50% { opacity: 1; }
          51%, 100% { opacity: 0; }
        }

        .audio-player {
          margin-top: 8px;
        }

        .audio-player audio {
          width: 100%;
          max-width: 300px;
        }

        .input-container {
          padding: 20px;
          background: white;
          border-top: 1px solid #e1e5e9;
        }

        .input-wrapper {
          display: flex;
          gap: 12px;
          align-items: flex-end;
        }

        .input-wrapper textarea {
          flex: 1;
          border: 2px solid #e1e5e9;
          border-radius: 12px;
          padding: 12px 16px;
          font-size: 14px;
          resize: none;
          font-family: inherit;
          transition: border-color 0.2s;
        }

        .input-wrapper textarea:focus {
          outline: none;
          border-color: #007bff;
        }

        .input-wrapper textarea:disabled {
          background: #f8f9fa;
          opacity: 0.7;
        }

        .send-button {
          background: #007bff;
          color: white;
          border: none;
          border-radius: 12px;
          padding: 12px 16px;
          cursor: pointer;
          font-size: 16px;
          transition: background-color 0.2s;
          min-width: 50px;
          height: 50px;
        }

        .send-button:hover:not(:disabled) {
          background: #0056b3;
        }

        .send-button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
      `}</style>
    </div>
  )
} 