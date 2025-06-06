# 🗣️ LintSpeech

**Advanced Voice Cloning & Speech Editing with AI**

LintSpeech is a cutting-edge application that combines state-of-the-art AI models for voice cloning and speech editing. Built with the AG-UI protocol for real-time streaming interactions, it integrates Chatterbox TTS for voice synthesis and PlayDiffusion for advanced speech editing capabilities.

## ✨ Features

- 🎤 **Voice Cloning**: Create personalized voice profiles from audio samples
- 🎛️ **Speech Editing**: Advanced diffusion-based audio editing and manipulation  
- 💬 **Real-time Chat Interface**: Powered by AG-UI protocol for streaming responses
- 🔄 **Live Processing**: See progress updates as your audio is being generated/edited
- 🎯 **High Quality**: Leveraging state-of-the-art ML models for professional results

## 🛠️ Technology Stack

### Backend
- **FastAPI**: Modern Python web framework with automatic API documentation
- **AG-UI Protocol**: Real-time streaming communication with Server-Sent Events
- **Chatterbox TTS**: Advanced text-to-speech synthesis and voice cloning
- **PlayDiffusion**: Diffusion-based speech editing and audio manipulation
- **PyTorch**: Deep learning framework for AI models

### Frontend  
- **React**: Modern UI library with TypeScript support
- **AG-UI Client**: Protocol-compliant agent communication
- **Vite**: Fast build tool and development server
- **CSS-in-JS**: Styled components for responsive design

### Infrastructure
- **Docker**: Containerized deployment with GPU support
- **NVIDIA Runtime**: GPU acceleration for ML models
- **Docker Compose**: Multi-service orchestration

## 🚀 Quick Start

### Prerequisites

- Docker and Docker Compose
- NVIDIA GPU with CUDA support (recommended)
- At least 8GB RAM
- 10GB+ free disk space for models

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd lintspeech
   ```

2. **Start the application**
   ```bash
   docker-compose up --build
   ```

3. **Access the application**
   - Frontend: http://localhost:5173
   - Backend API: http://localhost:8000
   - API Documentation: http://localhost:8000/docs

### First Time Setup

1. **Enroll Your Voice**: Upload a 10-30 second audio sample
2. **Get Your Voice ID**: Copy the generated user ID for future sessions  
3. **Start Creating**: Generate speech or edit existing audio files

## 💡 Usage Examples

### Voice Generation
```
Generate speech from this text: "Hello, this is my cloned voice speaking!"
```

### Speech Editing  
```
Edit this audio file: /static/audio.wav and replace the word "hello" with "goodbye"
```

### Advanced Commands
```
Synthesize with emotion: Generate energetic speech saying "Let's get started!"
```

## 🔧 Development

### Local Development Setup

1. **Backend Development**
   ```bash
   cd backend
   pip install -r requirements.txt
   uvicorn main:app --reload
   ```

2. **Frontend Development**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

### Project Structure
```
lintspeech/
├── backend/
│   ├── main.py              # FastAPI application
│   ├── requirements.txt     # Python dependencies
│   └── Dockerfile          # Backend container
├── frontend/
│   ├── src/
│   │   ├── agents/         # AG-UI agent implementations
│   │   ├── components/     # React components
│   │   ├── App.tsx         # Main application
│   │   └── main.tsx        # Entry point
│   ├── package.json        # Node.js dependencies
│   └── vite.config.ts      # Vite configuration
├── docker-compose.yml      # Multi-service orchestration
└── README.md              # This file
```

## 🎯 Core Components

### AG-UI Integration
- **LintSpeechAgent**: Custom agent implementation for voice operations
- **ChatInterface**: Real-time streaming chat UI
- **Event Handling**: Process AG-UI protocol events (TEXT_MESSAGE_*, RUN_*)

### Voice Processing Pipeline
1. **Enrollment**: Extract speaker embeddings from voice samples
2. **Synthesis**: Generate speech using Chatterbox TTS with voice cloning
3. **Editing**: Apply diffusion-based modifications with PlayDiffusion
4. **Streaming**: Real-time progress updates via Server-Sent Events

### API Endpoints
- `POST /enroll` - Upload voice sample for profile creation
- `POST /awp` - AG-UI protocol endpoint for agent communication
- `GET /health` - Health check and model status
- `GET /static/*` - Serve generated audio files

## 🔒 Security & Privacy

- Voice profiles are stored locally with unique UUIDs
- No voice data is transmitted to external services
- All processing happens on your infrastructure
- Audio files are automatically cleaned up after sessions

## 🛠️ Troubleshooting

### Common Issues

**GPU Not Detected**
```bash
# Check NVIDIA Docker runtime
docker run --rm --gpus all nvidia/cuda:11.0-base nvidia-smi
```

**Port Conflicts**
```bash
# Use different ports
docker-compose up --build -e FRONTEND_PORT=3000 -e BACKEND_PORT=8080
```

**Model Loading Errors**
- Ensure sufficient disk space (10GB+)
- Check internet connection for model downloads
- Verify CUDA compatibility

### Performance Optimization

- **GPU Memory**: Reduce batch sizes if running out of VRAM
- **Storage**: Use SSD for faster model loading
- **Memory**: Increase Docker memory limits for large models

## 📈 Roadmap

- [ ] Multiple voice profile management
- [ ] Batch audio processing
- [ ] Real-time voice conversion
- [ ] Advanced emotion control
- [ ] Audio effect libraries
- [ ] Cloud deployment templates

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- **Chatterbox TTS**: https://github.com/resemble-ai/chatterbox
- **PlayDiffusion**: https://github.com/playht/PlayDiffusion  
- **AG-UI Protocol**: https://github.com/ag-ui-protocol/ag-ui

## 📞 Support

- Create an issue for bug reports
- Check existing issues for known problems
- Join our Discord community for discussions

---

**Made with ❤️ for the AI voice community** 