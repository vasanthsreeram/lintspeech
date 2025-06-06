import React, { useState } from 'react'
import { LintSpeechAgent, createLintSpeechAgent } from './agents/LintSpeechAgent'
import { ChatInterface } from './components/ChatInterface'
import { VoiceEnrollment } from './components/VoiceEnrollment'

function App() {
  const [agent] = useState<LintSpeechAgent>(() => createLintSpeechAgent())
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [showEnrollment, setShowEnrollment] = useState(true)

  const handleEnrollmentComplete = (userId: string) => {
    setCurrentUserId(userId)
    setShowEnrollment(false)
    console.log('Voice enrolled with ID:', userId)
  }

  const handleStartOver = () => {
    setCurrentUserId(null)
    setShowEnrollment(true)
    // Reset agent messages
    agent.messages = []
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>🗣️ LintSpeech</h1>
        <p>Advanced Voice Cloning & Speech Editing with AI</p>
        {currentUserId && (
          <div className="user-info">
            <span>Voice Profile: {currentUserId.slice(0, 8)}...</span>
            <button onClick={handleStartOver} className="reset-button">
              🔄 Start Over
            </button>
          </div>
        )}
      </header>

      <main className="app-main">
        {showEnrollment ? (
          <VoiceEnrollment onEnrollmentComplete={handleEnrollmentComplete} />
        ) : (
          <ChatInterface agent={agent} />
        )}
      </main>

      <footer className="app-footer">
        <p>
          Powered by{' '}
          <a href="https://github.com/resemble-ai/chatterbox" target="_blank" rel="noopener noreferrer">
            Chatterbox TTS
          </a>
          {' • '}
          <a href="https://github.com/playht/PlayDiffusion" target="_blank" rel="noopener noreferrer">
            PlayDiffusion
          </a>
          {' • '}
          <a href="https://github.com/ag-ui-protocol/ag-ui" target="_blank" rel="noopener noreferrer">
            AG-UI Protocol
          </a>
        </p>
      </footer>

      <style jsx>{`
        .app {
          min-height: 100vh;
          display: flex;
          flex-direction: column;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        }

        .app-header {
          text-align: center;
          padding: 40px 20px;
          color: white;
        }

        .app-header h1 {
          margin: 0 0 12px 0;
          font-size: 48px;
          font-weight: bold;
          text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.3);
        }

        .app-header p {
          margin: 0 0 20px 0;
          font-size: 18px;
          opacity: 0.9;
        }

        .user-info {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 16px;
          background: rgba(255, 255, 255, 0.2);
          padding: 12px 20px;
          border-radius: 25px;
          backdrop-filter: blur(10px);
          max-width: 400px;
          margin: 0 auto;
        }

        .user-info span {
          font-size: 14px;
          font-weight: 500;
        }

        .reset-button {
          background: rgba(255, 255, 255, 0.3);
          color: white;
          border: 1px solid rgba(255, 255, 255, 0.5);
          border-radius: 20px;
          padding: 8px 16px;
          cursor: pointer;
          font-size: 14px;
          transition: all 0.2s;
        }

        .reset-button:hover {
          background: rgba(255, 255, 255, 0.4);
          transform: translateY(-1px);
        }

        .app-main {
          flex: 1;
          padding: 20px;
          display: flex;
          justify-content: center;
          align-items: center;
        }

        .app-footer {
          text-align: center;
          padding: 20px;
          color: rgba(255, 255, 255, 0.8);
          font-size: 14px;
        }

        .app-footer a {
          color: rgba(255, 255, 255, 0.9);
          text-decoration: none;
          font-weight: 500;
          transition: color 0.2s;
        }

        .app-footer a:hover {
          color: white;
          text-decoration: underline;
        }

        @media (max-width: 768px) {
          .app-header h1 {
            font-size: 36px;
          }
          
          .app-header p {
            font-size: 16px;
          }
          
          .app-main {
            padding: 10px;
          }
          
          .user-info {
            flex-direction: column;
            gap: 8px;
          }
        }
      `}</style>
    </div>
  )
}

export default App 