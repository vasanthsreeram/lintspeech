#!/bin/bash

# LintSpeech Startup Script
# Advanced Voice Cloning & Speech Editing with AI

set -e

echo "🗣️  Starting LintSpeech..."
echo "Advanced Voice Cloning & Speech Editing with AI"
echo "================================================="

# Check if Docker is installed
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed. Please install Docker first."
    echo "Visit: https://docs.docker.com/get-docker/"
    exit 1
fi

# Check if Docker Compose is installed
if ! command -v docker-compose &> /dev/null; then
    echo "❌ Docker Compose is not installed. Please install Docker Compose first."
    echo "Visit: https://docs.docker.com/compose/install/"
    exit 1
fi

# Create data directory if it doesn't exist
if [ ! -d "data" ]; then
    echo "📁 Creating data directory..."
    mkdir -p data/profiles data/audio
fi

# Check for NVIDIA Docker runtime (optional but recommended)
if command -v nvidia-docker &> /dev/null || docker info | grep -q nvidia; then
    echo "🚀 NVIDIA Docker runtime detected - GPU acceleration enabled"
else
    echo "⚠️  NVIDIA Docker runtime not detected - running on CPU"
    echo "   For GPU acceleration, install nvidia-docker2"
fi

# Function to cleanup on exit
cleanup() {
    echo ""
    echo "🛑 Shutting down LintSpeech..."
    docker-compose down
}

# Set trap to cleanup on script exit
trap cleanup EXIT INT TERM

# Start the application
echo ""
echo "🚀 Starting services..."
docker-compose up --build

echo ""
echo "✅ LintSpeech started successfully!"
echo ""
echo "🌐 Access your application:"
echo "   Frontend: http://localhost:5173"
echo "   Backend:  http://localhost:8000"
echo "   API Docs: http://localhost:8000/docs"
echo ""
echo "📋 Quick Start:"
echo "   1. Open http://localhost:5173 in your browser"
echo "   2. Upload a voice sample (10-30 seconds)"
echo "   3. Start generating and editing speech!"
echo ""
echo "⏹️  Press Ctrl+C to stop the application"

# Keep the script running until interrupted
while true; do
    sleep 1
done 