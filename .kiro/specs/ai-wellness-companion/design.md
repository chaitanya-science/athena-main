# AI Wellness Companion Design Document

## Overview

The AI Wellness Companion is a voice-activated therapeutic assistant designed to run on a Raspberry Pi, providing emotional support and companionship for individuals living alone and elderly users. The system combines conversational AI with natural voice interaction to create an empathetic, always-available companion that maintains appropriate boundaries around medical advice.

The design prioritizes simplicity, reliability, and privacy while delivering a natural conversational experience that can develop meaningful relationships over time.

## Architecture

### System Architecture

```mermaid
graph TB
    A[Audio Input - Microphone] --> B[Wake Word Detection]
    B --> C[Speech-to-Text Service]
    C --> D[Conversation Manager]
    D --> E[AI Response Generator]
    E --> F[Text-to-Speech Service]
    F --> G[Audio Output - Speaker]
    
    D --> H[Memory Manager]
    H --> I[Local Storage]
    
    D --> J[Crisis Detection Module]
    J --> K[Resource Provider]
    
    L[System Monitor] --> M[Health Check Service]
    M --> N[User Notification]
    
    subgraph "External Services"
        O[OpenAI API]
        P[Speech Services]
    end
    
    E --> O
    C --> P
    F --> P
```

### Design Rationale

**Raspberry Pi Platform**: Chosen for its affordability, reliability, and ability to run offline components while maintaining internet connectivity for AI services. This ensures the system remains accessible to elderly users with limited technical expertise.

**Hybrid Processing Model**: Critical components like wake word detection and basic system monitoring run locally for privacy and reliability, while advanced AI processing leverages cloud services for superior conversational quality.

**Modular Architecture**: Each component is designed as an independent module to facilitate maintenance, testing, and future enhancements without disrupting the entire system.

## Components and Interfaces

### 1. Audio Processing Pipeline

**Wake Word Detection Engine**
- **Technology**: Lightweight local model (Porcupine or similar)
- **Interface**: Continuous audio stream monitoring
- **Rationale**: Local processing ensures privacy and reduces latency for activation

**Speech-to-Text Service**
- **Technology**: Cloud-based service (Google Speech-to-Text)
- **Interface**: Audio chunks → Text transcription
- **Rationale**: Cloud services provide superior accuracy for varied speech patterns and accents

**Text-to-Speech Service**
- **Technology**: Neural TTS with emotional expression capabilities
- **Interface**: Text + emotion context → Natural audio
- **Rationale**: High-quality neural voices create more engaging and comforting interactions

### 2. Conversation Management System

**Conversation Manager**
- **Responsibilities**: 
  - Session management
  - Context maintenance
  - Response routing
  - Privacy controls
- **Interface**: Text input/output with context preservation
- **Rationale**: Centralized conversation logic ensures consistent behavior and easier maintenance

**Memory Manager**
- **Technology**: Local SQLite database with encrypted storage
- **Interface**: Store/retrieve conversation context and user preferences
- **Rationale**: Local storage protects privacy while enabling relationship development

### 3. AI Response Generation

**Response Generator**
- **Technology**: Multiple viable options with different cost/performance tradeoffs:
  - **Primary Option**: OpenAI GPT-4o-mini with custom system prompts (~$0.15/1M input tokens, highly customizable)
  - **Alternative**: Anthropic Claude 3.5 Haiku (~$0.25/1M tokens, strong safety features)
  - **Budget Option**: Google Gemini 1.5 Flash (free tier: 15 requests/minute, good performance)
  - **Local Option**: Ollama with Llama 3.2 3B (completely free, optimized for smaller hardware)
- **Interface**: Context + user input → Empathetic response
- **Rationale**: GPT-4o-mini provides excellent cost efficiency and customization through system prompts, making it ideal for therapeutic applications. Gemini Flash offers a generous free tier for prototyping. Local options like Ollama provide zero ongoing costs and complete privacy.

**Crisis Detection Module**
- **Technology**: Keyword analysis + sentiment analysis
- **Interface**: Text analysis → Risk assessment + resource recommendations
- **Rationale**: Automated detection ensures consistent crisis response while maintaining therapeutic boundaries

### 4. System Reliability Components

**Health Check Service**
- **Responsibilities**: Monitor all system components, network connectivity, and hardware status
- **Interface**: Periodic health reports + user notifications
- **Rationale**: Proactive monitoring prevents service disruptions and provides clear user communication

**Auto-Update Manager**
- **Responsibilities**: Handle system updates without user intervention
- **Interface**: Background update process with rollback capabilities
- **Rationale**: Ensures security and functionality improvements without burdening users

## Data Models

### Conversation Session
```python
class ConversationSession:
    session_id: str
    user_id: str
    start_time: datetime
    end_time: Optional[datetime]
    conversation_history: List[Message]
    emotional_context: EmotionalState
    privacy_level: PrivacyLevel
```

### User Profile
```python
class UserProfile:
    user_id: str
    preferences: Dict[str, Any]
    conversation_memories: List[Memory]
    crisis_contacts: List[Contact]
    privacy_settings: PrivacySettings
    last_interaction: datetime
```

### Message
```python
class Message:
    message_id: str
    timestamp: datetime
    speaker: Speaker  # USER or COMPANION
    content: str
    emotional_tone: Optional[str]
    confidence_score: float
```

### Memory
```python
class Memory:
    memory_id: str
    content: str
    importance_score: float
    created_date: datetime
    last_referenced: datetime
    memory_type: MemoryType  # PERSONAL, PREFERENCE, CONVERSATION
```

## Error Handling

### Audio Processing Errors
- **Wake word detection failures**: Provide audio feedback and troubleshooting guidance after 3 consecutive failures
- **Speech recognition errors**: Politely request clarification with natural language
- **Audio output failures**: Fall back to visual indicators if available, attempt system restart

### Network Connectivity Issues
- **Internet loss**: Inform user of limited functionality, maintain basic conversation using cached responses
- **API service failures**: Implement exponential backoff retry logic, provide graceful degradation messages
- **Partial connectivity**: Prioritize essential services, queue non-critical requests

### System Resource Management
- **Memory constraints**: Implement conversation history pruning with importance-based retention
- **Storage limitations**: Automatic cleanup of temporary files, user notification for critical space issues
- **CPU overload**: Dynamic quality adjustment for real-time processing components

### Crisis Situation Handling
- **Self-harm detection**: Immediate provision of crisis hotline information with empathetic delivery
- **Medical emergency keywords**: Clear guidance to contact emergency services while maintaining supportive tone
- **Repeated distress patterns**: Gentle recommendation of professional mental health resources

## Testing Strategy

### Unit Testing
- **Audio Processing**: Mock audio inputs for wake word detection and speech recognition accuracy
- **Conversation Logic**: Test response generation with various emotional contexts and user inputs
- **Memory Management**: Validate data persistence, retrieval, and privacy controls
- **Crisis Detection**: Comprehensive testing of keyword detection and appropriate resource provision

### Integration Testing
- **End-to-End Conversations**: Simulate complete user interactions from wake word to response
- **Hardware Integration**: Test microphone, speaker, and Raspberry Pi performance under various conditions
- **Network Resilience**: Validate behavior during connectivity issues and service outages
- **Privacy Compliance**: Ensure data handling meets privacy requirements throughout the system

### User Acceptance Testing
- **Accessibility Testing**: Validate system usability for elderly users and those with speech impediments
- **Emotional Response Testing**: Ensure appropriate empathetic responses across various emotional states
- **Long-term Relationship Testing**: Validate memory retention and relationship development over extended periods
- **Crisis Response Testing**: Verify appropriate and timely crisis resource provision

### Performance Testing
- **Response Latency**: Ensure 5-second response time requirement is consistently met
- **Wake Word Accuracy**: Validate 95% accuracy target under various acoustic conditions
- **System Reliability**: Test 30-second startup time and continuous operation stability
- **Resource Utilization**: Monitor CPU, memory, and storage usage under normal and peak loads

## Security and Privacy Considerations

### Data Protection
- **Local Data Encryption**: All stored conversation data encrypted using AES-256
- **Transmission Security**: TLS 1.3 for all external API communications
- **Automatic Data Cleanup**: Temporary audio files deleted immediately after processing
- **User Control**: Granular privacy settings and selective memory deletion capabilities

### Access Control
- **No Remote Access**: System operates independently without remote administration capabilities
- **Physical Security**: Secure boot process and tamper detection for Raspberry Pi hardware
- **API Key Management**: Secure storage and rotation of external service credentials

### Compliance
- **GDPR Compliance**: User consent mechanisms and data portability features
- **Healthcare Privacy**: Appropriate boundaries around medical advice and crisis intervention
- **Audit Logging**: Comprehensive logging of system actions for troubleshooting without storing personal content