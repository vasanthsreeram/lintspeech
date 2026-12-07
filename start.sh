#!/bin/bash

# LintSpeech Development Startup Script
# Advanced Voice Cloning & Speech Editing with AI

set -e

echo "🗣️  Starting LintSpeech (Development Mode)..."
echo "Advanced Voice Cloning & Speech Editing with AI"
echo "================================================="

# Check if Python 3 is installed
if ! command -v python3 &> /dev/null; then
    echo "❌ Python 3 is not installed. Please install Python 3.8+ first."
    exit 1
fi

# Check if we're in the right directory
if [ ! -f "backend/main.py" ]; then
    echo "❌ Please run this script from the project root directory"
    echo "   Expected structure: backend/main.py should exist"
    exit 1
fi

# Create data directory if it doesn't exist
if [ ! -d "data" ]; then
    echo "📁 Creating data directory..."
    mkdir -p data/profiles data/audio
fi

# Function to cleanup on exit
cleanup() {
    echo ""
    echo "🛑 Shutting down LintSpeech..."
    # Kill any Python processes running main.py
    pkill -f "python.*main.py" 2>/dev/null || true
    echo "✅ Cleanup complete"
}

# Set trap to cleanup on script exit
trap cleanup EXIT INT TERM

echo ""
echo "🔧 Setting up backend environment..."

# Navigate to backend directory
cd backend

# Check if virtual environment exists, create if not
if [ ! -d "venv" ]; then
    echo "📦 Creating Python virtual environment..."
    python3 -m venv venv
fi

# Activate virtual environment
echo "🔌 Activating virtual environment..."
source venv/bin/activate

# Install/update dependencies
echo "📚 Installing dependencies..."
pip install --upgrade pip > /dev/null 2>&1
pip install -r requirements.txt > /dev/null 2>&1

echo ""
echo "🚀 Starting LintSpeech backend on port 8573..."
echo "   - Backend API: http://localhost:8573"
echo "   - Frontend UI: http://localhost:8573"
echo "   - Health Check: http://localhost:8573/health"
echo "   - API Docs: http://localhost:8573/docs"
echo ""

# Start the backend server
echo "🌟 Server starting..."
python main.py &

# Wait a moment for server to start
sleep 3

# Check if server started successfully
if curl -s http://localhost:8573/health > /dev/null 2>&1; then
    echo "✅ LintSpeech started successfully!"
    echo ""
    echo "🌐 Open your browser and go to: http://localhost:8573"
    echo ""
    echo "📋 Quick Start:"
    echo "   1. Open http://localhost:8573 in your browser"
    echo "   2. Upload a voice sample (10-30 seconds)"
    echo "   3. Start generating and editing speech!"
    echo ""
    echo "🔧 Development Features:"
    echo "   - Fast startup (no Docker build time)"
    echo "   - Easy debugging and development"
    echo "   - Frontend and backend on same port"
    echo ""
    echo "⏹️  Press Ctrl+C to stop the application"
    echo ""
    
    # Keep the script running until interrupted
    while true; do
        sleep 1
    done
else
    echo "❌ Failed to start server. Check the logs above for errors."
    exit 1
fi 