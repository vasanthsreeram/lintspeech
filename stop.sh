#!/bin/bash

# LintSpeech Stop Script
# Stops the development server

echo "🛑 Stopping LintSpeech development server..."

# Kill any Python processes running main.py
pkill -f "python.*main.py" 2>/dev/null || true

# Kill the start.sh script
pkill -f "start.sh" 2>/dev/null || true

echo "✅ LintSpeech stopped successfully!" 