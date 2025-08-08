#!/bin/bash

# 🚀 AI Wellness Companion - One-Line Deployment Script
# Usage: curl -sSL https://raw.githubusercontent.com/chaitanya-science/athena/main/deploy.sh | bash

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging function
log() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1"
    exit 1
}

# Header
echo -e "${BLUE}"
cat << 'EOF'
🌟 ===================================================
   AI WELLNESS COMPANION - DEPLOYMENT SCRIPT
   Automated Raspberry Pi 4 Setup
===================================================
EOF
echo -e "${NC}"

# Check if running on Raspberry Pi
if [[ ! -f /proc/device-tree/model ]] || ! grep -q "Raspberry Pi" /proc/device-tree/model 2>/dev/null; then
    warn "This script is designed for Raspberry Pi. Continuing anyway..."
fi

# Check if running as root
if [[ $EUID -eq 0 ]]; then
    error "This script should not be run as root. Please run as a regular user with sudo privileges."
fi

# Check prerequisites
log "Checking prerequisites..."

# Check sudo access
if ! sudo -n true 2>/dev/null; then
    warn "This script requires sudo access. You may be prompted for your password."
fi

# Update system
log "Updating system packages..."
sudo apt update -qq && sudo apt upgrade -y -qq

# Install essential packages
log "Installing essential packages..."
sudo apt install -y -qq curl wget git build-essential python3 python3-pip alsa-utils pulseaudio pulseaudio-utils

# Install Node.js
log "Installing Node.js 18..."
if ! command -v node &> /dev/null || [[ $(node --version | cut -d'v' -f2 | cut -d'.' -f1) -lt 18 ]]; then
    # Install nvm
    curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
    export NVM_DIR="$HOME/.nvm"
    [ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
    
    # Install Node.js 18
    nvm install 18
    nvm use 18
    nvm alias default 18
    
    # Add to bashrc
    echo 'export NVM_DIR="$HOME/.nvm"' >> ~/.bashrc
    echo '[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"' >> ~/.bashrc
    echo '[ -s "$NVM_DIR/bash_completion" ] && \. "$NVM_DIR/bash_completion"' >> ~/.bashrc
else
    log "Node.js $(node --version) already installed"
fi

# Verify Node.js
if ! command -v node &> /dev/null; then
    error "Node.js installation failed"
fi

log "Node.js $(node --version) and npm $(npm --version) installed successfully"

# Clone repository
log "Cloning AI Wellness Companion repository..."
if [[ -d "$HOME/athena" ]]; then
    warn "Directory $HOME/athena already exists. Backing up to athena-backup-$(date +%Y%m%d)"
    mv "$HOME/athena" "$HOME/athena-backup-$(date +%Y%m%d)"
fi

cd "$HOME"
git clone https://github.com/chaitanya-science/athena.git
cd athena

# Install dependencies
log "Installing Node.js dependencies (this may take 10-15 minutes)..."
npm install

# Create configuration
log "Setting up configuration..."
if [[ ! -f config.json ]]; then
    cp config.template.json config.json
    log "Configuration template created at config.json"
    log "Please edit config.json with your API keys before starting the service"
fi

# Create logs directory
mkdir -p logs

# Build application
log "Building application..."
npm run build

# Configure audio (basic setup)
log "Configuring audio system..."
# Add user to audio group
sudo usermod -a -G audio $USER

# Test audio devices
log "Available audio devices:"
echo "Recording devices:"
arecord -l || true
echo "Playback devices:"
aplay -l || true

# Create systemd service
log "Creating systemd service..."
NODE_PATH=$(which node)
WORK_DIR="$HOME/athena"

sudo tee /etc/systemd/system/ai-wellness-companion.service > /dev/null << EOF
[Unit]
Description=AI Wellness Companion
After=network.target sound.service

[Service]
Type=simple
User=$USER
WorkingDirectory=$WORK_DIR
ExecStart=$NODE_PATH $WORK_DIR/dist/main.js
Restart=always
RestartSec=10
Environment=NODE_ENV=production
StandardOutput=append:$WORK_DIR/logs/service.log
StandardError=append:$WORK_DIR/logs/service-error.log

# Security settings
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=$WORK_DIR

[Install]
WantedBy=multi-user.target
EOF

# Enable service
sudo systemctl daemon-reload
sudo systemctl enable ai-wellness-companion

# Create monitoring script
log "Creating monitoring script..."
cat > "$HOME/monitor-wellness.sh" << 'EOF'
#!/bin/bash
echo "=== AI Wellness Companion Status ==="
echo "Date: $(date)"
echo "Uptime: $(uptime)"
echo "Memory: $(free -h | grep Mem)"
echo "Disk: $(df -h / | tail -1)"
echo "Service Status: $(systemctl is-active ai-wellness-companion)"
echo "CPU Temperature: $(vcgencmd measure_temp 2>/dev/null || echo 'N/A')"
echo "=== Recent Logs ==="
tail -10 $HOME/athena/logs/application.log 2>/dev/null || echo "No application logs yet"
EOF

chmod +x "$HOME/monitor-wellness.sh"

# Run tests
log "Running comprehensive tests..."
if node comprehensive-test-suite.js; then
    log "All tests passed! ✅"
else
    warn "Some tests failed. Please check the configuration."
fi

# Final instructions
echo -e "${GREEN}"
cat << 'EOF'

🎉 ===================================================
   DEPLOYMENT COMPLETE!
===================================================

Next Steps:
1. Configure API Keys:
   nano ~/athena/config.json

2. Add your API keys:
   - OpenAI API key: https://platform.openai.com
   - Google Cloud credentials: https://console.cloud.google.com
   - Porcupine access key: https://console.picovoice.ai

3. Test audio setup:
   arecord -d 5 test.wav && aplay test.wav

4. Start the service:
   sudo systemctl start ai-wellness-companion

5. Check status:
   sudo systemctl status ai-wellness-companion

6. Monitor the system:
   ~/monitor-wellness.sh

7. View logs:
   tail -f ~/athena/logs/application.log

🎤 Say "Hey Assistant" to start chatting!

For detailed setup instructions, see:
📖 ~/athena/DEPLOYMENT.md

Issues? Report at:
🐛 https://github.com/chaitanya-science/athena/issues

===================================================
EOF
echo -e "${NC}"

log "Deployment script completed successfully!"
log "Remember to configure your API keys in ~/athena/config.json before starting the service."
