import React, { useState } from 'react'

interface VoiceEnrollmentProps {
  onEnrollmentComplete: (userId: string) => void
}

export const VoiceEnrollment: React.FC<VoiceEnrollmentProps> = ({ 
  onEnrollmentComplete 
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) {
      // Validate file type
      if (!file.type.startsWith('audio/')) {
        setError('Please select an audio file')
        return
      }
      
      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        setError('File size must be less than 10MB')
        return
      }
      
      setSelectedFile(file)
      setError(null)
    }
  }

  const handleUpload = async () => {
    if (!selectedFile) return

    setIsUploading(true)
    setError(null)

    try {
      const formData = new FormData()
      formData.append('voice_sample', selectedFile)

      const response = await fetch('http://localhost:8000/enroll', {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        throw new Error(`Upload failed: ${response.statusText}`)
      }

      const result = await response.json()
      onEnrollmentComplete(result.user_id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <div className="voice-enrollment">
      <h3>🎤 Voice Enrollment</h3>
      <p>Upload a voice sample to create your voice profile for cloning:</p>
      
      <div className="upload-area">
        <input
          type="file"
          accept="audio/*"
          onChange={handleFileSelect}
          disabled={isUploading}
          id="voice-file"
        />
        <label htmlFor="voice-file" className="file-label">
          {selectedFile ? selectedFile.name : 'Choose audio file...'}
        </label>
      </div>

      {error && (
        <div className="error-message">
          ❌ {error}
        </div>
      )}

      <button
        onClick={handleUpload}
        disabled={!selectedFile || isUploading}
        className="upload-button"
      >
        {isUploading ? '⏳ Enrolling...' : '📤 Enroll Voice'}
      </button>

      <div className="tips">
        <h4>💡 Tips for best results:</h4>
        <ul>
          <li>Use clear, high-quality audio (at least 16kHz sample rate)</li>
          <li>Record 10-30 seconds of natural speech</li>
          <li>Avoid background noise and echo</li>
          <li>Speak in your natural voice and pace</li>
        </ul>
      </div>

      <style jsx>{`
        .voice-enrollment {
          max-width: 500px;
          margin: 0 auto;
          padding: 24px;
          background: white;
          border-radius: 12px;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
        }

        .voice-enrollment h3 {
          margin: 0 0 16px 0;
          color: #333;
          font-size: 24px;
        }

        .voice-enrollment p {
          margin: 0 0 24px 0;
          color: #666;
          line-height: 1.5;
        }

        .upload-area {
          position: relative;
          margin-bottom: 16px;
        }

        .upload-area input[type="file"] {
          position: absolute;
          opacity: 0;
          width: 100%;
          height: 100%;
          cursor: pointer;
        }

        .file-label {
          display: block;
          padding: 16px 20px;
          border: 2px dashed #ddd;
          border-radius: 8px;
          text-align: center;
          cursor: pointer;
          transition: all 0.2s;
          color: #666;
        }

        .file-label:hover {
          border-color: #007bff;
          background: #f8f9ff;
        }

        .upload-area input:disabled + .file-label {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .error-message {
          background: #fee;
          color: #c33;
          padding: 12px 16px;
          border-radius: 8px;
          margin-bottom: 16px;
          border: 1px solid #fcc;
        }

        .upload-button {
          width: 100%;
          background: #007bff;
          color: white;
          border: none;
          border-radius: 8px;
          padding: 14px 20px;
          font-size: 16px;
          cursor: pointer;
          transition: background-color 0.2s;
          margin-bottom: 24px;
        }

        .upload-button:hover:not(:disabled) {
          background: #0056b3;
        }

        .upload-button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .tips {
          background: #f8f9fa;
          padding: 16px;
          border-radius: 8px;
          border-left: 4px solid #007bff;
        }

        .tips h4 {
          margin: 0 0 12px 0;
          color: #333;
          font-size: 16px;
        }

        .tips ul {
          margin: 0;
          padding-left: 20px;
        }

        .tips li {
          margin-bottom: 8px;
          color: #666;
          line-height: 1.4;
        }
      `}</style>
    </div>
  )
} 