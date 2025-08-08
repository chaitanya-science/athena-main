# 🚀 Raspberry Pi 4 Deployment Guide

## *Complete Setup Instructions for AI Wellness Companion*

<div align="center">

[![Raspberry Pi](https://img.shields.io/badge/Raspberry%20Pi%204-Tested-success?style=for-the-badge&logo=raspberry-pi&logoColor=white)](https://www.raspberrypi.org/)
[![Ubuntu](https://img.shields.io/badge/Ubuntu%2022.04-Compatible-orange?style=for-the-badge&logo=ubuntu&logoColor=white)](https://ubuntu.com/)
[![Raspberry Pi OS](https://img.shields.io/badge/Raspberry%20Pi%20OS-Supported-red?style=for-the-badge&logo=raspberry-pi&logoColor=white)](https://www.raspberrypi.org/software/)

</div>

---

## 📋 **Prerequisites**

### **Hardware Checklist**
- [ ] **Raspberry Pi 4** (4GB RAM minimum, 8GB recommended)
- [ ] **MicroSD Card** (64GB Class 10 or better)
- [ ] **USB Microphone** (USB Audio Class compatible)
- [ ] **Speakers or Headphones** (3.5mm jack or USB)
- [ ] **Ethernet Cable** (recommended for stability)
- [ ] **Power Supply** (Official Raspberry Pi 4 power adapter)
- [ ] **Case with Cooling** (heatsink or fan recommended)

### **Software Requirements**
- [ ] **Operating System**: Raspberry Pi OS (64-bit) or Ubuntu 22.04 LTS
- [ ] **Internet Connection**: For initial setup and API calls
- [ ] **SSH Access**: Optional but recommended for remote management

---

## 🔧 **Step 1: Operating System Setup**

### **Option A: Raspberry Pi OS (Recommended)**

1. **Download Raspberry Pi Imager:**
   ```bash
   # On your computer, download from:
   # https://www.raspberrypi.org/software/
   ```

2. **Flash the OS:**
   - Open Raspberry Pi Imager
   - Choose "Raspberry Pi OS (64-bit)"
   - Select your microSD card
   - **Enable SSH** in advanced options
   - Set username/password
   - Configure WiFi (optional)
   - Flash the image

3. **First Boot:**
   ```bash
   # Insert SD card and boot Pi
   # Complete the setup wizard
   # Enable SSH: Preferences > Raspberry Pi Configuration > Interfaces
   ```

### **Option B: Ubuntu 22.04 LTS**

1. **Download Ubuntu Server:**
   ```bash
   # Download from: https://ubuntu.com/download/raspberry-pi
   # Choose Ubuntu Server 22.04 LTS (64-bit)
   ```

2. **Flash and Configure:**
   - Use Raspberry Pi Imager or Balena Etcher
   - Edit `/boot/network-config` for WiFi (if needed)
   - Enable SSH by creating empty `ssh` file in boot partition

---

## 🌐 **Step 2: Initial System Configuration**

### **Connect via SSH (Recommended)**
```bash
# From your computer
ssh pi@<raspberry-pi-ip-address>
# Default user: pi, password: raspberry (change immediately)
```

### **Update System**
```bash
# Update package lists and system
sudo apt update && sudo apt upgrade -y

# Install essential packages
sudo apt install -y curl wget git build-essential python3 python3-pip

# Reboot to ensure all updates are applied
sudo reboot
```

### **Configure Audio System**
```bash
# Install audio utilities
sudo apt install -y alsa-utils pulseaudio pulseaudio-utils

# List audio devices
arecord -l  # Recording devices (microphones)
aplay -l   # Playback devices (speakers)

# Test microphone
arecord -d 5 -f cd test.wav && aplay test.wav

# Set default audio devices (if needed)
sudo nano /etc/asound.conf
```

**Example `/etc/asound.conf`:**
```
pcm.!default {
    type hw
    card 1  # USB microphone card number
}
ctl.!default {
    type hw
    card 1
}
```

---

## 📦 **Step 3: Node.js Installation**

### **Install Node.js 18+ (Latest LTS)**
```bash
# Remove old versions
sudo apt remove -y nodejs npm

# Install Node Version Manager (nvm)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash

# Reload bash profile
source ~/.bashrc

# Install and use Node.js 18
nvm install 18
nvm use 18
nvm alias default 18

# Verify installation
node --version  # Should show v18.x.x
npm --version   # Should show 8.x.x or higher
```

### **Alternative: Direct Installation**
```bash
# If nvm doesn't work, use NodeSource repository
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# Verify installation
node --version
npm --version
```

---

## 🔐 **Step 4: API Keys Setup**

### **OpenAI API Key**
1. **Get API Key:**
   - Visit [OpenAI Platform](https://platform.openai.com)
   - Create account and navigate to API Keys
   - Create new secret key
   - **Save securely** - you won't see it again

2. **Test API Access:**
   ```bash
   curl https://api.openai.com/v1/models \
     -H "Authorization: Bearer YOUR_API_KEY"
   ```

### **Google Cloud Speech API**
1. **Setup Google Cloud:**
   - Visit [Google Cloud Console](https://console.cloud.google.com)
   - Create new project or select existing
   - Enable "Speech-to-Text API" and "Text-to-Speech API"
   - Create service account key (JSON format)

2. **Download Credentials:**
   ```bash
   # Upload the JSON file to your Pi
   scp google-credentials.json pi@<pi-ip>:~/
   ```

### **Porcupine Wake Word Detection**
1. **Get Access Key:**
   - Visit [Picovoice Console](https://console.picovoice.ai)
   - Create account and get access key
   - Note: Free tier includes 3 wake word models

---

## 🚀 **Step 5: Application Installation**

### **Clone and Setup**
```bash
# Navigate to home directory
cd ~

# Clone the repository
git clone https://github.com/chaitanya-science/athena.git
cd athena

# Install dependencies (this may take 10-15 minutes on Pi)
npm install

# Create logs directory
mkdir -p logs
```

### **Configuration**
```bash
# Copy configuration template
cp config.template.json config.json

# Edit configuration with your API keys
nano config.json
```

**Complete `config.json` example:**
```json
{
  "openai": {
    "apiKey": "sk-your-openai-api-key-here",
    "model": "gpt-4o-mini",
    "maxTokens": 150,
    "temperature": 0.7
  },
  "google": {
    "keyFilePath": "/home/pi/google-credentials.json",
    "speechToText": {
      "languageCode": "en-US",
      "sampleRateHertz": 16000,
      "encoding": "LINEAR16"
    },
    "textToSpeech": {
      "languageCode": "en-US",
      "voiceName": "en-US-Neural2-F",
      "audioEncoding": "MP3"
    }
  },
  "porcupine": {
    "accessKey": "your-porcupine-access-key-here",
    "keyword": "hey-assistant",
    "sensitivity": 0.5
  },
  "audio": {
    "sampleRate": 16000,
    "channels": 1,
    "bitsPerSample": 16,
    "microphoneIndex": 1,
    "speakerIndex": 0
  },
  "conversation": {
    "maxHistoryLength": 10,
    "contextWindow": 2000,
    "responseTimeout": 30000
  },
  "database": {
    "path": "./data/wellness_companion.db",
    "encryptionKey": "generate-a-secure-32-character-key-here",
    "backupInterval": 3600000
  },
  "performance": {
    "cacheEnabled": true,
    "cacheTTL": 30000,
    "maxCacheSize": 100,
    "metricsEnabled": true,
    "targetResponseTime": 5000
  },
  "security": {
    "enableEncryption": true,
    "logLevel": "info",
    "maxLogFiles": 10,
    "enableCrashReporting": false
  }
}
```

### **Build Application**
```bash
# Compile TypeScript
npm run build

# Verify build
ls -la dist/
```

---

## 🧪 **Step 6: Testing & Validation**

### **Audio System Test**
```bash
# Test microphone recording
arecord -D plughw:1,0 -d 5 -f cd test.wav
aplay test.wav

# Test microphone with application
node -e "
const mic = require('mic');
console.log('Testing microphone for 5 seconds...');
const micInstance = mic({ rate: 16000, channels: 1 });
micInstance.start();
setTimeout(() => micInstance.stop(), 5000);
"
```

### **API Connectivity Test**
```bash
# Test all APIs
node -e "
const config = require('./config.json');
console.log('Testing API connections...');

// Test OpenAI
fetch('https://api.openai.com/v1/models', {
  headers: { 'Authorization': \`Bearer \${config.openai.apiKey}\` }
}).then(r => console.log('OpenAI:', r.ok ? 'OK' : 'FAIL'));

console.log('Google Cloud: Check credentials file exists');
console.log('Porcupine: Will be tested on first run');
"
```

### **Comprehensive Test Suite**
```bash
# Run our comprehensive tests
node comprehensive-test-suite.js

# Expected output: 8/8 tests passing
```

---

## 🎯 **Step 7: First Run**

### **Manual Test Run**
```bash
# Start the application in development mode
npm run dev

# You should see:
# ✅ Audio system initialized
# ✅ Wake word detector ready
# ✅ AI services connected
# 🎤 Listening for "Hey Assistant"...
```

### **Test Voice Interaction**
1. **Say the wake word:** "Hey Assistant"
2. **Wait for confirmation:** Listen for acknowledgment sound
3. **Speak naturally:** "Hello, how are you?"
4. **Expect response:** AI should respond through speakers

### **If Issues Occur:**
```bash
# Check logs
tail -f logs/application.log

# Test individual components
npm run test

# Check system resources
htop
free -h
df -h
```

---

## ⚙️ **Step 8: Production Setup**

### **Create System Service**
```bash
# Create service file
sudo nano /etc/systemd/system/ai-wellness-companion.service
```

**Service configuration:**
```ini
[Unit]
Description=AI Wellness Companion
After=network.target sound.service

WorkingDirectory=/home/pi/athena
Type=forking
User=pi
Group=pi
StandardOutput=append:/home/pi/athena/logs/service.log
StandardError=append:/home/pi/athena/logs/service-error.log

# Security settings
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/home/pi/athena

[Install]
WantedBy=multi-user.target
```

### **Enable and Start Service**
```bash
# Reload systemd
sudo systemctl daemon-reload

# Enable service to start on boot
sudo systemctl enable ai-wellness-companion

# Start service now
sudo systemctl start ai-wellness-companion

# Check status
sudo systemctl status ai-wellness-companion

# View logs
journalctl -u ai-wellness-companion -f
```

---

## 📊 **Step 9: Monitoring & Maintenance**

### **Performance Monitoring**
```bash
# Create monitoring script
cat > ~/monitor.sh << 'EOF'
#!/bin/bash
echo "=== AI Wellness Companion Status ==="
echo "Date: $(date)"
echo "Uptime: $(uptime)"
echo "Memory: $(free -h | grep Mem)"
echo "Disk: $(df -h / | tail -1)"
echo "Service Status: $(systemctl is-active ai-wellness-companion)"
echo "CPU Temperature: $(vcgencmd measure_temp)"
echo "=== Recent Logs ==="
tail -10 /home/pi/athena/logs/application.log
EOF

chmod +x ~/monitor.sh
```

### **Automated Health Checks**
```bash
# Add to crontab for daily health check
(crontab -l 2>/dev/null; echo "0 9 * * * /home/pi/monitor.sh | mail -s 'AI Companion Status' your-email@example.com") | crontab -
```

### **Log Rotation**
```bash
# Create logrotate configuration
sudo nano /etc/logrotate.d/ai-wellness-companion
```

**Logrotate config:**
```
/home/pi/athena/logs/*.log {
    daily
    rotate 7
    compress
    delaycompress
    missingok
    notifempty
    create 644 pi pi
    postrotate
        systemctl reload ai-wellness-companion || true
    endscript
}
```

---

## 🚨 **Step 10: Troubleshooting**

### **Common Issues & Solutions**

<details>
<summary><b>🎤 Audio Not Working</b></summary>

**Symptoms:** No microphone input or speaker output

**Solutions:**
```bash
# Check ALSA configuration
cat /proc/asound/cards

# Reset audio system
sudo systemctl restart alsa-state
pulseaudio --kill && pulseaudio --start

# Check USB audio devices
lsusb | grep -i audio

# Test with specific device
arecord -D plughw:1,0 -d 5 test.wav
```

</details>

<details>
<summary><b>🔑 API Connection Issues</b></summary>

**Symptoms:** API timeout or authentication errors

**Solutions:**
```bash
# Test network connectivity
ping 8.8.8.8
curl -I https://api.openai.com

# Check API keys
node -e "console.log(require('./config.json').openai.apiKey.substring(0,10) + '...')"

# Verify credentials file
ls -la google-credentials.json
```

</details>

<details>
<summary><b>🧠 High Memory Usage</b></summary>

**Symptoms:** System slowdown, out of memory errors

**Solutions:**
```bash
# Check memory usage
free -h
ps aux --sort=-%mem | head

# Restart service
sudo systemctl restart ai-wellness-companion

# Increase swap if needed
sudo dphys-swapfile swapoff
sudo nano /etc/dphys-swapfile  # Set CONF_SWAPSIZE=2048
sudo dphys-swapfile setup
sudo dphys-swapfile swapon
```

</details>

<details>
<summary><b>⚡ Performance Issues</b></summary>

**Symptoms:** Slow response times, high CPU usage

**Solutions:**
```bash
# Check CPU temperature
vcgencmd measure_temp

# Monitor CPU usage
htop

# Run performance tests
node comprehensive-test-suite.js

# Optimize configuration
nano config.json  # Reduce maxTokens, increase cacheTTL
```

</details>

---

## 🔄 **Updates & Maintenance**

### **Updating the Application**
```bash
# Stop service
sudo systemctl stop ai-wellness-companion

# Backup current version
cp -r ~/athena ~/athena-backup-$(date +%Y%m%d)

# Pull latest changes
cd ~/athena
git pull origin main

# Install new dependencies
npm install

# Rebuild
npm run build

# Test before starting service
npm test

# Restart service
sudo systemctl start ai-wellness-companion
```

### **Regular Maintenance Tasks**

**Weekly:**
```bash
# System updates
sudo apt update && sudo apt upgrade -y

# Check disk space
df -h

# Review logs
journalctl -u ai-wellness-companion --since "1 week ago"
```

**Monthly:**
```bash
# Full system cleanup
sudo apt autoremove -y
sudo apt autoclean

# Database maintenance
sqlite3 data/wellness_companion.db "VACUUM;"

# Performance review
node comprehensive-test-suite.js
```

---

## 🎯 **Production Optimization**

### **Performance Tuning**
```bash
# GPU memory split (reduce if not using desktop)
sudo raspi-config  # Advanced Options > Memory Split > 64

# CPU governor (performance mode)
echo performance | sudo tee /sys/devices/system/cpu/cpu*/cpufreq/scaling_governor

# Network optimization
echo 'net.core.rmem_max = 16777216' | sudo tee -a /etc/sysctl.conf
echo 'net.core.wmem_max = 16777216' | sudo tee -a /etc/sysctl.conf
```

### **Security Hardening**
```bash
# Change default passwords
sudo passwd pi

# Disable unnecessary services
sudo systemctl disable bluetooth
sudo systemctl disable wifi-powersave@wlan0

# Configure firewall
sudo ufw enable
sudo ufw allow ssh
sudo ufw allow 22/tcp
```

---

## 📈 **Advanced Configuration**

### **Multi-User Setup**
```bash
# Create dedicated user for the service
sudo useradd -m -s /bin/bash wellness
sudo usermod -a -G audio wellness

# Move application to service user
sudo cp -r ~/athena /home/wellness/
sudo chown -R wellness:wellness /home/wellness/athena

# Update service file to use wellness user
sudo sed -i 's/User=pi/User=wellness/' /etc/systemd/system/ai-wellness-companion.service
```

### **Load Balancing (Multiple Pis)**
```bash
# Install nginx for load balancing
sudo apt install nginx

# Configure upstream servers
sudo nano /etc/nginx/sites-available/wellness-companion
```

---

## 🎉 **Deployment Complete!**

<div align="center">

### **🌟 Your AI Wellness Companion is Ready!**

**Test the complete setup:**
1. Say **"Hey Assistant"** 
2. Wait for acknowledgment
3. Say **"Hello, how are you today?"**
4. Enjoy your therapeutic conversation!

---

### **📊 Expected Performance**
- **Response Time:** < 5 seconds
- **CPU Usage:** 10-20% idle, 30-50% active
- **Memory Usage:** ~500MB
- **Wake Word Detection:** < 1 second

---

### **🆘 Support**
- **Documentation:** Check [README.md](./README.md)
- **Issues:** Report at [GitHub Issues](https://github.com/chaitanya-science/athena/issues)
- **Community:** Join [Discussions](https://github.com/chaitanya-science/athena/discussions)

### **👨‍💻 Created by [Chaitanya Mishra](https://github.com/chaitanya-science)**
*AI/ML Engineer & Rust Developer specializing in high-performance systems and machine learning*

**Happy Wellness Conversations! 🤗**

</div>
